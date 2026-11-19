"""Generate identical-path payload and center-of-mass comparisons with MuJoCo."""

import json
from pathlib import Path
from tempfile import TemporaryDirectory
import xml.etree.ElementTree as ET

import mujoco as mj
import numpy as np

import six_task as arm


KP, KD, JOINT_DAMPING, TORQUE_LIMIT = 260.0, 18.0, 0.6, 30.0
HALF = np.full(3, .025)
CENTER = np.array([.057, 0, 0])
OFFSET = CENTER + [0, 0, .10]
CASES = [
    ("empty", 0., CENTER),
    ("light-center", .50, CENTER),
    ("heavy-center", 1.40, CENTER),
    ("light-offset", .50, OFFSET),
    ("heavy-offset", 1.40, OFFSET),
]
ROUND = arm.rounded


def export_robot_xml():
    # Save while the six_task model is still the last XML loaded by MuJoCo.
    with TemporaryDirectory() as folder:
        filename = str(Path(folder) / "arm.xml")
        mj.mj_saveLastXML(filename, arm.MODEL)
        return Path(filename).read_text(encoding="utf-8")


def payload_model(robot_xml, mass, com):
    if mass == 0:
        return arm.MODEL
    robot = ET.fromstring(robot_xml)
    tool = next(body for body in robot.iter("body") if body.find("site[@name='tcp']") is not None)
    center_from_body = np.array([.10, 0, 0]) + com
    payload = ET.SubElement(tool, "body", name="payload_fixture",
                            pos=" ".join(map(str, center_from_body)))
    ET.SubElement(payload, "geom", name="payload_box", type="box",
                  size=" ".join(map(str, HALF)), mass=str(mass))
    model = mj.MjModel.from_xml_string(ET.tostring(robot, encoding="unicode"))
    assert model.nq == arm.MODEL.nq and model.nv == arm.MODEL.nv
    assert model.nu == arm.MODEL.nu and model.opt.timestep == arm.DT
    assert np.array_equal(model.actuator_ctrlrange, arm.MODEL.actuator_ctrlrange)
    # A uniform cube of side a has Ixx = m(a²+a²)/12, and similarly for y,z.
    assert np.isclose(model.body("payload_fixture").mass[0], mass)
    assert np.allclose(model.body("payload_fixture").inertia, mass * (2 * HALF[0])**2 / 6)
    return model


def make_reference():
    ik = mj.MjData(arm.MODEL)
    ik.qpos[:6] = [-.51, -.95, 1.70, 0, .82, 0]
    poses = []
    q = []
    positions = []
    phases = {phase: (duration, stop - start) for phase, duration, start, stop, _, _ in arm.DETOUR}
    first_tick = 0
    previous_phase = None
    for tick, phase, position, opening in arm.trajectory(arm.DETOUR):
        arm.solve_pose(ik, position, opening)
        q.append(ik.qpos.copy())
        positions.append(position)
        if phase != previous_phase:
            first_tick = tick
            previous_phase = phase
        if tick % arm.STRIDE == 0:
            duration, displacement = phases[phase]
            u = (tick - first_tick) * arm.DT / duration
            acceleration = displacement * (60 * u * (1 - 3 * u + 2 * u**2) / duration**2)
            poses.append({"tS": ROUND(tick * arm.DT), "phase": phase,
                          "positionM": ROUND(position), "quatWxyz": ROUND(arm.TARGET_QUAT),
                          "qRad": ROUND(ik.qpos[:6]),
                          "pointsM": ROUND(np.vstack((ik.xanchor[:6], ik.site_xpos[arm.TCP]))),
                          "shoulderOriginM": ROUND(ik.xanchor[1]),
                          "shoulderAxis": ROUND(ik.xaxis[1]),
                          "accelerationMps2": ROUND(acceleration)})
    q = np.array(q)
    qd = np.vstack((np.zeros(q.shape[1]), np.diff(q, axis=0) / arm.DT))
    return poses, np.array(positions), q, qd


def put_state(model, data, q, qd):
    data.qpos[:] = q
    data.qvel[:] = qd
    mj.mj_forward(model, data)


def reference_load(model, reference, base, com, mass, q, qd, qdd):
    zero = np.zeros(model.nv)
    put_state(model, reference, q, zero)
    rotation = reference.site_xmat[arm.TCP].reshape(3, 3)
    center = reference.site_xpos[arm.TCP] + rotation @ com
    if mass:
        assert np.allclose(center, reference.xipos[model.body("payload_fixture").id], atol=1e-10)
    gravity = model.opt.gravity
    lever = np.cross(center - reference.xanchor[:6], gravity / np.linalg.norm(gravity))
    lever = np.einsum("ij,ij->i", lever, reference.xaxis[:6])
    moment = mass * np.linalg.norm(gravity) * lever
    put_state(arm.MODEL, base, q, zero)
    bias_added = reference.qfrc_bias[:6] - base.qfrc_bias[:6]
    assert np.allclose(-moment, bias_added, atol=2e-6), (moment, bias_added)

    total = []
    for plant, state in [(model, reference), (arm.MODEL, base)]:
        put_state(plant, state, q, qd)
        state.qacc[:] = qdd
        effort = np.zeros(plant.nv)
        # qfrc = M(q)qdd + C(q, qd) + g(q). No controller or contact effort.
        mj.mj_rne(plant, state, 1, effort)
        total.append(effort[:6])
    added_effort = total[0] - total[1]
    return {
        "comWorldM": ROUND(center) if mass else None,
        "shoulderMomentNm": ROUND(moment[1]),
        "shoulderCompensationNm": ROUND(-moment[1]),
        "shoulderLeverArmM": ROUND(lever[1]) if mass else None,
        "baseMomentNm": ROUND(moment[0]),
        "shoulderDynamicAddedNm": ROUND(added_effort[1] - bias_added[1]),
        "shoulderTotalAddedNm": ROUND(added_effort[1]),
    }


def tracking_case(robot_xml, case, poses, positions, q, qd):
    name, mass, com = case
    model = payload_model(robot_xml, mass, com)
    actual = mj.MjData(model)
    prediction = mj.MjData(arm.MODEL)
    load_reference = mj.MjData(model)
    base_reference = mj.MjData(arm.MODEL)
    frames = []
    step_input = np.zeros(model.nu)
    put_state(model, actual, q[0], qd[0])
    metrics = dict(maxPositionErrorM=0., rmsPositionErrorM=0., maxOrientationErrorRad=0.,
                   maxCommandTorqueNm=0., maxAppliedTorqueNm=0., maxShoulderAppliedTorqueNm=0.,
                   minJointMarginRad=np.inf, limitSamples=0, obstacleContactSamples=0,
                   maxShoulderDynamicLoadNm=0.)
    for tick, q_ref in enumerate(q):
        if tick:
            actual.ctrl[:] = step_input
            mj.mj_step(model, actual)
            mj.mj_forward(model, actual)
        put_state(arm.MODEL, prediction, actual.qpos, actual.qvel)
        command = (prediction.qfrc_bias[:6] + JOINT_DAMPING * qd[tick, :6]
                   + KP * (q_ref[:6] - actual.qpos[:6])
                   + KD * (qd[tick, :6] - actual.qvel[:6]))
        applied = np.clip(command, -TORQUE_LIMIT, TORQUE_LIMIT)
        step_input[:6] = applied
        position = actual.site_xpos[arm.TCP]
        quat = arm.site_quat(actual)
        # Reference Cartesian poses are prescribed, not the DLS achieved pose.
        position_error = np.linalg.norm(positions[tick] - position)
        orientation_error = np.linalg.norm(arm.rotation_error(quat, arm.TARGET_QUAT))
        metrics["maxPositionErrorM"] = max(metrics["maxPositionErrorM"], position_error)
        metrics["rmsPositionErrorM"] += position_error**2
        metrics["maxOrientationErrorRad"] = max(metrics["maxOrientationErrorRad"], orientation_error)
        metrics["maxCommandTorqueNm"] = max(metrics["maxCommandTorqueNm"], np.max(np.abs(command)))
        metrics["maxAppliedTorqueNm"] = max(metrics["maxAppliedTorqueNm"], np.max(np.abs(applied)))
        metrics["maxShoulderAppliedTorqueNm"] = max(metrics["maxShoulderAppliedTorqueNm"], abs(applied[1]))
        metrics["minJointMarginRad"] = min(metrics["minJointMarginRad"], arm.joint_margin(actual.qpos[:6]))
        metrics["limitSamples"] += int(np.any(np.abs(command) > TORQUE_LIMIT))
        metrics["obstacleContactSamples"] += int(actual.ncon > 0)

        if tick % arm.STRIDE == 0:
            # Use a centered 20 ms finite-difference stencil to suppress
            # differentiation of the micrometer-level stopping tolerance of IK.
            width = 10
            if tick < width or tick + width >= len(q):
                velocity = np.zeros(model.nv)
                acceleration = np.zeros(model.nv)
            else:
                interval = width * arm.DT
                velocity = (q[tick + width] - q[tick - width]) / (2 * interval)
                acceleration = (q[tick + width] - 2 * q_ref + q[tick - width]) / interval**2
            gravity = reference_load(model, load_reference, base_reference, com, mass,
                                     q_ref, velocity, acceleration)
            metrics["maxShoulderDynamicLoadNm"] = max(metrics["maxShoulderDynamicLoadNm"],
                                                       abs(gravity["shoulderDynamicAddedNm"]))
            frames.append({
                "tS": poses[tick // arm.STRIDE]["tS"], "positionM": ROUND(position),
                "quatWxyz": ROUND(quat), "qRad": ROUND(actual.qpos[:6]),
                "pointsM": ROUND(np.vstack((actual.xanchor[:6], position))),
                "cargoCenterM": ROUND(actual.xipos[model.body("payload_fixture").id]) if mass else None,
                "commandTorqueNm": ROUND(command), "appliedTorqueNm": ROUND(applied),
                "positionErrorM": ROUND(position_error), "orientationErrorRad": ROUND(orientation_error),
                "gravity": gravity,
            })
    metrics["rmsPositionErrorM"] = np.sqrt(metrics["rmsPositionErrorM"] / len(q))
    assert metrics["obstacleContactSamples"] == 0
    assert metrics["minJointMarginRad"] > 0
    assert np.isfinite(list(metrics.values())).all()
    return {"id": name, "massKg": mass, "localComM": ROUND(com) if mass else None,
            "metrics": {key: value if isinstance(value, int) else ROUND(value)
                        for key, value in metrics.items()},
            "static": frames[0]["gravity"], "frames": frames}


def main():
    robot_xml = export_robot_xml()
    poses, positions, q_ref, qd_ref = make_reference()
    results = [tracking_case(robot_xml, case, poses, positions, q_ref, qd_ref) for case in CASES]
    path = Path(__file__).resolve().parents[1] / "web/lectures/data"
    capstone = json.loads((path / "six-task.json").read_text(encoding="utf-8"))
    original = capstone["scenarios"]["detour"]["frames"]
    for index, (initial, replay) in enumerate(zip(original, poses, strict=True)):
        assert initial["tS"] == replay["tS"]
        assert initial["desired"]["qRad"] == replay["qRad"]
        assert initial["desired"]["positionM"] == replay["positionM"]
        assert initial["actual"]["qRad"] == results[0]["frames"][index]["qRad"]
        for result in results:
            assert result["frames"][index]["tS"] == replay["tS"]
    assert all(case["frames"][0]["qRad"] == poses[0]["qRad"] for case in results)
    assert np.isclose(results[1]["static"]["shoulderLeverArmM"], results[2]["static"]["shoulderLeverArmM"])
    assert np.isclose(results[2]["static"]["shoulderMomentNm"] / results[1]["static"]["shoulderMomentNm"],
                      CASES[2][1] / CASES[1][1])
    assert np.isclose(results[2]["metrics"]["maxShoulderDynamicLoadNm"]
                      / results[1]["metrics"]["maxShoulderDynamicLoadNm"], CASES[2][1] / CASES[1][1])
    assert results[4]["static"]["shoulderLeverArmM"] > results[2]["static"]["shoulderLeverArmM"]
    assert results[4]["metrics"]["maxPositionErrorM"] > results[2]["metrics"]["maxPositionErrorM"]
    dataset = {
        "model": capstone["model"],
        "obstacle": capstone["obstacle"],
        "payload": {"halfSizeM": ROUND(HALF), "offsetConvention": "Fixed in the TCP frame. +X points down; +Z points along world +X at the prescribed orientation. The offset uses an ideal massless rigid fixture.",
                    "inertiaModel": "Uniform cube at its center of mass. A fixed child body applies the parallel-axis effect through the engine.",
                    "attachmentModel": "Payload is rigidly attached before the run. Grasp friction and constraint slip are omitted."},
        "validation": {"dtS": arm.DT, "replayDtS": arm.DT * arm.STRIDE,
                       "checkedSamples": len(q_ref), "gravityMps2": ROUND(arm.MODEL.opt.gravity),
                       "kpNmPerRad": KP, "kdNmSPerRad": KD, "dampingNmSPerRad": JOINT_DAMPING,
                       "torqueLimitNm": TORQUE_LIMIT, "initialJointVelocityRadS": ROUND(qd_ref[0, :6]),
                       "controller": "Same joint PD, backward-difference reference velocity and damping feedforward for all cases. The bias feedforward evaluates the empty arm at each measured joint state. Each sample shows the clamped control value for the following integration step when one exists.",
                       "dynamicLoadMethod": "Loaded minus empty inverse dynamics at the same reference state, less the static gravity compensation. A centered 20 ms half-width finite difference estimates joint velocity and acceleration, with zero derivatives at endpoints."},
        "reference": poses, "cases": results,
    }
    (path / "payload.json").write_text(json.dumps(dataset, ensure_ascii=False, separators=(",", ":")) + "\n",
                                      encoding="utf-8")
    for case in results:
        print(case["id"], case["static"], case["metrics"])


if __name__ == "__main__":
    main()
