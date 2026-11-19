"""Generate the six-axis lecture replay with MuJoCo. Run from the repo root."""
from pathlib import Path
import json

import mujoco as mj
import numpy as np


DT = 0.002
STRIDE = 20
DAMPING = 0.025
ROTATION_WEIGHT_M = 0.18
IK_POSITION_TOL = 1e-5
IK_ORIENTATION_TOL = 3e-5
OBSTACLE = np.array([0.44, 0, 0.26])
OBSTACLE_HALF = np.array([0.065, 0.09, 0.105])
CARGO_HALF = np.full(3, 0.025)
CARGO_RADIUS = np.linalg.norm(CARGO_HALF)
REST_OFFSET = np.array([0, 0, -0.04])
START = np.array([0.43, -0.24, 0.30])
GOAL = np.array([0.43, 0.24, 0.30])
HIGH_START = START + [0, 0, 0.18]
HIGH_GOAL = GOAL + [0, 0, 0.18]
APPROACH = START + [0, 0, 0.10]
RETREAT = GOAL + [0, 0, 0.10]
TARGET_QUAT = np.array([np.sqrt(0.5), 0, np.sqrt(0.5), 0])
IDENTITY_QUAT = np.array([1.0, 0, 0, 0])
OPEN = 0.090
CLOSED = 0.052
NAMES = ["base_yaw", "shoulder_pitch", "elbow_pitch",
         "wrist_roll", "wrist_pitch", "tool_roll"]
LIMITS = np.array([[-2.7, 2.7], [-1.7, 1.15], [0.12, 2.65],
                   [-2.9, 2.9], [-2.05, 2.05], [-2.9, 2.9]])
RADII = [0.03, 0.029, 0.024, 0.027, 0.022, 0.018]
LINK_GEOMS = ["base_link", "upper_link", "fore_link", "wrist_shell",
              "tool_stem", "tool_tip", "left_finger", "right_finger"]
# The forearm ends at the wrist center, also the start of the tool stem.
# Test the distal tip and fingers against the forearm even though their
# housings connect through that intentional overlap.
SELF_PAIRS = (
    [("base_link", geom) for geom in LINK_GEOMS[2:]]
    + [("upper_link", geom) for geom in LINK_GEOMS[3:]]
    + [("fore_link", geom) for geom in LINK_GEOMS[5:]]
)


def make_model():
    def joint(index, axis):
        low, high = LIMITS[index]
        return f'<joint name="{NAMES[index]}" axis="{axis}" range="{low} {high}"/>'

    def link(index, fromto, mass):
        return f'<geom name="{LINK_GEOMS[index]}" type="capsule" fromto="{fromto}" size="{RADII[index]}" mass="{mass}"/>'

    def finger(side, sign):
        return f'''<body pos=".085 {sign * .032} 0">
            <joint name="{side}_jaw" type="slide" axis="0 {sign} 0" range="0 .025" armature=".005"/>
            <geom name="{side}_finger" type="capsule" fromto="0 0 0 .046 0 0" size=".006" mass=".018"/>
        </body>'''

    motors = "".join(f'<motor joint="{name}" ctrlrange="-30 30"/>' for name in NAMES)
    return mj.MjModel.from_xml_string(f'''
        <mujoco model="educational six-axis arm">
          <compiler angle="radian"/>
          <option timestep="{DT}" integrator="implicitfast"/>
          <default>
            <joint limited="true" armature=".035" damping=".6"/>
            <geom contype="1" conaffinity="2" friction=".6 .005 .0001"/>
          </default>
          <worldbody>
            <geom name="obstacle" type="box" pos="{' '.join(map(str, OBSTACLE))}"
              size="{' '.join(map(str, OBSTACLE_HALF))}" contype="2" conaffinity="1"/>
            <body pos="0 0 .11">
              {joint(0, "0 0 1")}
              {link(0, "0 0 0 0 0 .19", .9)}
              <body pos="0 0 .19">
                {joint(1, "0 1 0")}
                {link(1, "0 0 0 .34 0 0", 1.05)}
                <body pos=".34 0 0">
                  {joint(2, "0 1 0")}
                  {link(2, "0 0 0 .29 0 0", .75)}
                  <body pos=".29 0 0">
                    {joint(3, "1 0 0")}
                    <inertial pos="0 0 0" mass=".08" diaginertia=".0003 .0003 .0003"/>
                    <body>
                      {joint(4, "0 1 0")}
                      <geom name="wrist_shell" type="sphere" size="{RADII[3]}" mass=".09"/>
                      <body>
                        {joint(5, "1 0 0")}
                        {link(4, "0 0 0 .095 0 0", .13)}
                        <geom name="tool_tip" type="sphere" pos=".10 0 0" size="{RADII[5]}" mass=".025"/>
                        <site name="tcp" pos=".10 0 0" size=".006"/>
                        {finger("left", 1)}
                        {finger("right", -1)}
                      </body>
                    </body>
                  </body>
                </body>
              </body>
            </body>
          </worldbody>
          <actuator>
            {motors}
            <position joint="left_jaw" kp="240" kv="8" ctrlrange="0 .023"/>
            <position joint="right_jaw" kp="240" kv="8" ctrlrange="0 .023"/>
          </actuator>
        </mujoco>''')


MODEL = make_model()
TCP = MODEL.site("tcp").id
BOX = MODEL.geom("obstacle").id
ARM_GEOMS = [MODEL.geom(name).id for name in LINK_GEOMS]
SELF_GEOMS = [(MODEL.geom(first).id, MODEL.geom(second).id, f"{first} / {second}")
              for first, second in SELF_PAIRS]
FLOOR_GEOMS = np.array(ARM_GEOMS[1:])
FLOOR_RADII = MODEL.geom_size[FLOOR_GEOMS, 0]
# The half-length is zero for a sphere. It is measured along local Z for a capsule.
FLOOR_HALF_LENGTHS = np.where(MODEL.geom_type[FLOOR_GEOMS] == mj.mjtGeom.mjGEOM_CAPSULE,
                              MODEL.geom_size[FLOOR_GEOMS, 1], 0)
J_POS = np.zeros((3, MODEL.nv))
J_ROT = np.zeros((3, MODEL.nv))


def jaw_displacement(opening):
    return 0.5 * (opening - CLOSED)


def site_quat(data):
    quat = np.zeros(4)
    mj.mju_mat2Quat(quat, data.site_xmat[TCP])
    return quat


def rotation_error(current_quat, target_quat):
    # q_target * conjugate(q_current) corresponds to R_target R_current^T.
    # Its axis-angle vector is expressed in the world frame, like mj_jacSite.
    inverse = np.zeros(4)
    relative = np.zeros(4)
    rotvec = np.zeros(3)
    mj.mju_negQuat(inverse, current_quat)
    mj.mju_mulQuat(relative, target_quat, inverse)
    if relative[0] < 0:
        relative *= -1
    mj.mju_quat2Vel(rotvec, relative, 1.0)
    return rotvec


def solve_pose(ik, position, opening):
    ik.qpos[6:] = jaw_displacement(opening)
    for iteration in range(60):
        mj.mj_kinematics(MODEL, ik)
        translation = position - ik.site_xpos[TCP]
        rotation = rotation_error(site_quat(ik), TARGET_QUAT)
        translation_norm = np.linalg.norm(translation)
        rotation_norm = np.linalg.norm(rotation)
        if translation_norm <= IK_POSITION_TOL and rotation_norm <= IK_ORIENTATION_TOL:
            return translation_norm, rotation_norm, iteration
        mj.mj_comPos(MODEL, ik)
        mj.mj_jacSite(MODEL, ik, J_POS, J_ROT, TCP)
        jacobian = np.vstack((J_POS[:, :6], ROTATION_WEIGHT_M * J_ROT[:, :6]))
        error = np.r_[translation, ROTATION_WEIGHT_M * rotation]
        delta = jacobian.T @ np.linalg.solve(
            jacobian @ jacobian.T + DAMPING**2 * np.eye(6), error
        )
        delta *= min(1, .18 / max(np.linalg.norm(delta), 1e-12))
        ik.qpos[:6] = np.clip(ik.qpos[:6] + delta, LIMITS[:, 0], LIMITS[:, 1])
    raise RuntimeError(f"IK failed at {position}: position {translation_norm}, angle {rotation_norm}")


def arm_clearance(data):
    distances = [mj.mj_geomDistance(MODEL, data, geom, BOX, 1.0, None) for geom in ARM_GEOMS]
    index = int(np.argmin(distances))
    return distances[index], LINK_GEOMS[index]


def self_clearance(data):
    return min((mj.mj_geomDistance(MODEL, data, first, second, 2.0, None), pair)
               for first, second, pair in SELF_GEOMS)


def floor_clearance(data):
    # The world Z component of local Z is row 3, column 3 of geom_xmat.
    # Subtracting the downward capsule-axis projection and radius gives the
    # lowest point of each geom above the reference plane at world Z = 0.
    distances = (data.geom_xpos[FLOOR_GEOMS, 2] - FLOOR_RADII
                 - FLOOR_HALF_LENGTHS * np.abs(data.geom_xmat[FLOOR_GEOMS, 8]))
    index = np.argmin(distances)
    return distances[index], LINK_GEOMS[index + 1]


def box_sdf(point):
    outside = np.abs(point - OBSTACLE) - OBSTACLE_HALF
    return np.linalg.norm(np.maximum(outside, 0)) + min(np.max(outside), 0)


def cargo_sweep_clearance(before, after):
    # The box signed-distance function is 1-Lipschitz. Subtracting half the
    # center displacement from the midpoint bound covers the entire segment.
    return box_sdf((before + after) / 2) - CARGO_RADIUS - np.linalg.norm(after - before) / 2


def rounded(value):
    return np.round(value, 7).tolist()


def state(data, velocity, prescribed_position=None, ik_pos=None, ik_rot=None):
    result = {
        "positionM": rounded(data.site_xpos[TCP]),
        "quatWxyz": rounded(site_quat(data)),
        "qRad": rounded(data.qpos[:6]),
        "qdRadS": rounded(velocity),
        "pointsM": rounded(np.vstack((data.xanchor[:6], data.site_xpos[TCP]))),
        "axesM": rounded(data.xaxis[:6]),
    }
    if prescribed_position is not None:
        result.update(ikPositionM=result["positionM"], ikQuatWxyz=result["quatWxyz"],
                      positionM=rounded(prescribed_position), quatWxyz=rounded(TARGET_QUAT),
                      ikPositionErrorM=rounded(ik_pos), ikOrientationErrorRad=rounded(ik_rot))
    return result


# Durations are exact multiples of the physics timestep.
DIRECT = [
    ("direct", 2.4, START, GOAL, CLOSED, CLOSED),
]
DETOUR = [
    ("lift", .96, START, HIGH_START, CLOSED, CLOSED),
    ("transfer", 2.4, HIGH_START, HIGH_GOAL, CLOSED, CLOSED),
    ("lower", .96, HIGH_GOAL, GOAL, CLOSED, CLOSED),
]
PICK_PLACE = [
    ("open", .48, APPROACH, APPROACH, CLOSED, OPEN),
    ("approach", .96, APPROACH, START, OPEN, OPEN),
    ("close", .48, START, START, OPEN, CLOSED),
    ("attach", .24, START, START, CLOSED, CLOSED),
    ("lift", .96, START, HIGH_START, CLOSED, CLOSED),
    ("transfer", 2.4, HIGH_START, HIGH_GOAL, CLOSED, CLOSED),
    ("lower", .96, HIGH_GOAL, GOAL, CLOSED, CLOSED),
    ("release", .48, GOAL, GOAL, CLOSED, OPEN),
    ("retreat", .96, GOAL, RETREAT, OPEN, OPEN),
]


def trajectory(segments):
    tick = 0
    for index, (phase, duration, start, goal, opening, end_opening) in enumerate(segments):
        steps = round(duration / DT)
        for step in range(steps + 1):
            if step == steps and index != len(segments) - 1:
                break
            u = step / steps
            s = u**3 * (10 + u * (-15 + 6 * u))
            yield tick + step, phase, start + s * (goal - start), opening + s * (end_opening - opening)
        tick += steps


def joint_margin(q):
    return float(min(np.min(q - LIMITS[:, 0]), np.min(LIMITS[:, 1] - q)))


def evaluate(segments, run_simulation, carry_object=False):
    ik = mj.MjData(MODEL)
    ik.qpos[:6] = [-.51, -.95, 1.70, 0, .82, 0]
    sim = mj.MjData(MODEL) if run_simulation else None
    held_center = START + REST_OFFSET
    held_quat = IDENTITY_QUAT.copy()
    local_offset = None
    local_quat = np.zeros(4)
    attached = False
    frames = []
    phase_metrics = {}
    minimum_plan = (np.inf, 0, None, "")
    minimum_actual = (np.inf, 0, None, "")
    minimum_actual_arm = (np.inf, 0, None, "")
    model_minima = {}
    minimum_cargo = np.inf
    minimum_plan_cargo = np.inf
    first_plan_collision = None
    collision_samples = 0
    contact_samples = 0
    attach_check = None
    max_ik_pos = max_ik_rot = max_ik_iteration = 0
    max_pos = max_rot = sum_pos_sq = sum_rot_sq = max_joint_error = 0
    min_joint_margin = np.inf
    max_torque = 0
    prior_phase = None
    prior_desired_q = None
    prior_ctrl = None
    prior_target = None

    def record(kind, candidate, at_tick, phase):
        distance, geom = candidate
        if kind not in model_minima or distance < model_minima[kind][0]:
            model_minima[kind] = (distance, at_tick, geom, phase)

    for tick, phase, target, opening in trajectory(segments):
        ik_pos, ik_rot, iterations = solve_pose(ik, target, opening)
        reference_velocity = (ik.qpos[:6] - prior_desired_q) / DT if tick else np.zeros(6)
        max_ik_pos = max(max_ik_pos, ik_pos)
        max_ik_rot = max(max_ik_rot, ik_rot)
        max_ik_iteration = max(max_ik_iteration, iterations)
        plan_distance, plan_geom = arm_clearance(ik)
        record("PlanSelf", self_clearance(ik), tick, phase)
        plan_floor = floor_clearance(ik)
        if plan_distance < minimum_plan[0]:
            minimum_plan = (plan_distance, tick, plan_geom, phase)
        if plan_distance <= 0:
            if first_plan_collision is None:
                first_plan_collision = (plan_distance, tick, plan_geom, phase)
            collision_samples += 1
        min_joint_margin = min(min_joint_margin, joint_margin(ik.qpos[:6]))
        pos_error = rot_error = None
        cargo_distance = plan_cargo_distance = actual_arm_distance = None
        displayed_clearance = plan_distance
        if sim is not None:
            if tick == 0:
                sim.qpos[:] = ik.qpos
                mj.mj_forward(MODEL, sim)
            else:
                sim.ctrl[:] = prior_ctrl
                mj.mj_step(MODEL, sim)
                mj.mj_forward(MODEL, sim)
            actual_distance, actual_geom = arm_clearance(sim)
            actual_arm_distance = actual_distance
            record("ActualSelf", self_clearance(sim), tick, phase)
            actual_floor = floor_clearance(sim)
            if actual_arm_distance < minimum_actual_arm[0]:
                minimum_actual_arm = (actual_arm_distance, tick, actual_geom, phase)
            # The obstacle and the arm/gripper are the only contact-enabled pair.
            contact_samples += int(sim.ncon > 0)
            previous_center = held_center.copy()
            previously_attached = attached
            if carry_object and phase != prior_phase:
                if phase == "attach":
                    attached = True
                    rotation = sim.site_xmat[TCP].reshape(3, 3)
                    local_offset = rotation.T @ (held_center - sim.site_xpos[TCP])
                    inverse = np.zeros(4)
                    mj.mju_negQuat(inverse, site_quat(sim))
                    mj.mju_mulQuat(local_quat, inverse, held_quat)
                    attach_check = {
                        "timeS": rounded(tick * DT),
                        "centerErrorM": rounded(np.linalg.norm(local_offset - [.04, 0, 0])),
                        "jawOpeningM": rounded(CLOSED + np.sum(sim.qpos[6:])),
                    }
                if phase == "release":
                    attached = False
            if attached or previously_attached:
                held_center = sim.site_xpos[TCP] + sim.site_xmat[TCP].reshape(3, 3) @ local_offset
                mj.mju_mulQuat(held_quat, site_quat(sim), local_quat)
                cargo_distance = cargo_sweep_clearance(previous_center, held_center)
                minimum_cargo = min(minimum_cargo, cargo_distance)
                plan_cargo_distance = cargo_sweep_clearance(
                    prior_target + REST_OFFSET, target + REST_OFFSET
                )
                minimum_plan_cargo = min(minimum_plan_cargo, plan_cargo_distance)
                # The enclosing cargo sphere also bounds every orientation of
                # the cube vertically along the interpolated center segment.
                actual_floor = min(actual_floor, (min(previous_center[2], held_center[2])
                                                   - CARGO_RADIUS, "cargo_swept_sphere"))
                plan_floor = min(plan_floor, (min(prior_target[2], target[2])
                                               + REST_OFFSET[2] - CARGO_RADIUS, "cargo_swept_sphere"))
                if cargo_distance < actual_distance:
                    actual_distance, actual_geom = cargo_distance, "cargo_swept_sphere"
            displayed_clearance = actual_distance
            if actual_distance < minimum_actual[0]:
                minimum_actual = (actual_distance, tick, actual_geom, phase)
            pos_error = np.linalg.norm(target - sim.site_xpos[TCP])
            rot_error = np.linalg.norm(rotation_error(site_quat(sim), TARGET_QUAT))
            max_pos = max(max_pos, pos_error)
            max_rot = max(max_rot, rot_error)
            sum_pos_sq += pos_error**2
            sum_rot_sq += rot_error**2
            max_joint_error = max(max_joint_error, np.max(np.abs(ik.qpos[:6] - sim.qpos[:6])))
            min_joint_margin = min(min_joint_margin, joint_margin(sim.qpos[:6]))
            torque = (sim.qfrc_bias[:6] + .6 * reference_velocity
                      + 260 * (ik.qpos[:6] - sim.qpos[:6])
                      + 18 * (reference_velocity - sim.qvel[:6]))
            actual_torque = np.clip(torque, -30, 30)
            max_torque = max(max_torque, np.max(np.abs(actual_torque)))
            prior_ctrl = np.r_[actual_torque, jaw_displacement(opening), jaw_displacement(opening)]
            record("ActualFloor", actual_floor, tick, phase)
        record("PlanFloor", plan_floor, tick, phase)
        if phase not in phase_metrics:
            phase_metrics[phase] = {"startTimeS": rounded(tick * DT),
                                    "minClearanceM": float(displayed_clearance)}
        phase_metrics[phase]["minClearanceM"] = min(
            phase_metrics[phase]["minClearanceM"], displayed_clearance
        )
        if tick % STRIDE == 0 or phase != prior_phase:
            frame = {
                "tS": rounded(tick * DT), "phase": phase,
                "desired": state(ik, reference_velocity, target, ik_pos, ik_rot),
                "actual": state(sim, sim.qvel[:6]) if sim is not None else None,
                "cargo": {"centerM": rounded(held_center), "quatWxyz": rounded(held_quat),
                          "attached": attached} if carry_object else None,
                "gripperOpeningM": rounded(CLOSED + np.sum(sim.qpos[6:]) if sim is not None else opening),
                "desiredGripperOpeningM": rounded(opening),
                "clearanceM": rounded(displayed_clearance),
                "planClearanceM": rounded(plan_distance),
                "actualArmClearanceM": rounded(actual_arm_distance) if actual_arm_distance is not None else None,
                "cargoClearanceM": rounded(cargo_distance) if cargo_distance is not None else None,
                "planCargoClearanceM": rounded(plan_cargo_distance) if plan_cargo_distance is not None else None,
                "positionErrorM": rounded(pos_error) if pos_error is not None else None,
                "orientationErrorRad": rounded(rot_error) if rot_error is not None else None,
            }
            frames.append(frame)
        prior_phase = phase
        prior_desired_q = ik.qpos[:6].copy()
        prior_target = target

    def witness(minimum):
        distance, at_tick, geom, when = minimum
        return {"clearanceM": rounded(distance), "timeS": rounded(at_tick * DT),
                "entity": geom, "phase": when}

    checks = tick + 1
    for phase_result in phase_metrics.values():
        phase_result["minClearanceM"] = rounded(phase_result["minClearanceM"])
    metrics = {
        "durationS": rounded(tick * DT), "checkedSamples": checks,
        "minPlanClearanceM": rounded(minimum_plan[0]), "planWitness": witness(minimum_plan),
        "planCollisionSamples": collision_samples,
        "firstPlanCollision": witness(first_plan_collision) if first_plan_collision is not None else None,
        "minJointMarginRad": rounded(min_joint_margin),
        "maxIkPositionErrorM": rounded(max_ik_pos),
        "maxIkOrientationErrorRad": rounded(max_ik_rot),
        "maxIkIterations": max_ik_iteration,
        "phases": phase_metrics,
    }
    for kind, minimum in model_minima.items():
        metrics[f"min{kind}ClearanceM"] = rounded(minimum[0])
        metrics[f"{kind[0].lower() + kind[1:]}Witness"] = witness(minimum)
    if run_simulation:
        metrics.update(minActualClearanceM=rounded(minimum_actual[0]),
                       actualWitness=witness(minimum_actual),
                       minActualArmClearanceM=rounded(minimum_actual_arm[0]),
                       actualArmWitness=witness(minimum_actual_arm),
                       contactSamples=contact_samples,
                       maxPositionErrorM=rounded(max_pos),
                       rmsPositionErrorM=rounded(np.sqrt(sum_pos_sq / checks)),
                       maxOrientationErrorRad=rounded(max_rot),
                       rmsOrientationErrorRad=rounded(np.sqrt(sum_rot_sq / checks)),
                       maxJointTrackingErrorRad=rounded(max_joint_error),
                       maxAppliedTorqueNm=rounded(max_torque))
    if carry_object:
        metrics.update(minCargoClearanceM=rounded(minimum_cargo),
                       minPlanCargoClearanceM=rounded(minimum_plan_cargo),
                       attachCheck=attach_check,
                       cargoPlacementErrorM=rounded(np.linalg.norm(held_center - (GOAL + REST_OFFSET))))
    return {
        "valid": bool(minimum_plan[0] > 0 and minimum_plan_cargo > 0
                      and (not run_simulation or (minimum_actual[0] > 0 and contact_samples == 0))),
        "metrics": metrics,
        "frames": frames,
    }


def main():
    probe = mj.MjData(MODEL)
    probe.qpos[:6] = [0, 0, 2.6, 0, 1.5, 0]
    assert joint_margin(probe.qpos[:6]) > 0
    mj.mj_kinematics(MODEL, probe)
    probe_distance, probe_pair = self_clearance(probe)
    assert probe_pair == "base_link / tool_stem" and probe_distance < -.01
    self_probe = {"qRad": rounded(probe.qpos[:6]), "clearanceM": rounded(probe_distance),
                  "entity": probe_pair}
    # A downward pose that stays within the joint limits crosses world Z = 0.
    probe.qpos[:6] = [0, 1.1, .2, 0, 0, 0]
    assert joint_margin(probe.qpos[:6]) > 0
    mj.mj_kinematics(MODEL, probe)
    assert floor_clearance(probe)[0] < -.01

    direct = evaluate(DIRECT, False)
    detour = evaluate(DETOUR, True)
    pick_place = evaluate(PICK_PLACE, True, carry_object=True)
    assert not direct["valid"] and direct["metrics"]["minPlanClearanceM"] < -.015, direct["metrics"]
    assert all(frame["actual"] is None for frame in direct["frames"])
    assert direct["frames"][0]["planClearanceM"] > .010
    assert direct["frames"][-1]["planClearanceM"] > .010
    for replay in [direct, detour, pick_place]:
        metrics = replay["metrics"]
        assert metrics["minPlanSelfClearanceM"] > 0, metrics
        assert metrics["minPlanFloorClearanceM"] > 0, metrics
    for replay in [detour, pick_place]:
        metrics = replay["metrics"]
        assert replay["valid"], metrics
        assert metrics["maxPositionErrorM"] < .010, metrics
        assert metrics["maxOrientationErrorRad"] < .035, metrics
        assert metrics["minJointMarginRad"] > .015, metrics
        assert metrics["minActualClearanceM"] > .010, metrics
        assert metrics["minPlanClearanceM"] > .010, metrics
        assert metrics["minActualSelfClearanceM"] > 0, metrics
        assert metrics["minActualFloorClearanceM"] > 0, metrics
        assert metrics["contactSamples"] == 0, metrics
        assert metrics["maxAppliedTorqueNm"] < 30, metrics
    for index in [0, -1]:
        assert direct["frames"][index]["desired"]["positionM"] == detour["frames"][index]["desired"]["positionM"]
        assert direct["frames"][index]["desired"]["quatWxyz"] == detour["frames"][index]["desired"]["quatWxyz"]
    pick_metrics = pick_place["metrics"]
    assert pick_metrics["minCargoClearanceM"] > .010, pick_metrics
    assert pick_metrics["minPlanCargoClearanceM"] > .010, pick_metrics
    assert pick_metrics["cargoPlacementErrorM"] < .010, pick_metrics
    assert pick_metrics["attachCheck"]["centerErrorM"] < .005, pick_metrics
    assert abs(pick_metrics["attachCheck"]["jawOpeningM"] - CLOSED) < .008, pick_metrics
    cargo_states = {frame["phase"]: frame["cargo"]["attached"] for frame in pick_place["frames"]}
    assert cargo_states == dict(zip([phase[0] for phase in PICK_PLACE],
                                    [False, False, False, True, True, True, True, False, False]))
    data = {
        "model": {"jointNames": NAMES, "jointLimitsRad": LIMITS.tolist(),
                  "pointNames": ["J1", "J2", "J3", "J4", "J5", "J6", "TCP"],
                  "links": {"baseM": .19, "upperM": .34, "forearmM": .29},
                  "toolOffsetM": .10, "geomRadiiM": RADII, "dtS": DT,
                  "replayDtS": DT * STRIDE, "engine": f"MuJoCo {mj.__version__}",
                  "gripper": {"openM": OPEN, "closedM": CLOSED, "fingerRadiusM": .006,
                              "fingerStartXFromTcpM": -.015, "fingerEndXFromTcpM": .031}},
        "obstacle": {"name": "obstacle", "centerM": OBSTACLE.tolist(),
                     "halfSizeM": OBSTACLE_HALF.tolist()},
        "cargo": {"halfSizeM": CARGO_HALF.tolist(), "startCenterM": rounded(START + REST_OFFSET),
                  "goalCenterM": rounded(GOAL + REST_OFFSET), "sphereRadiusM": rounded(CARGO_RADIUS)},
        "validation": {"ikDamping": DAMPING, "ikOrientationWeightM": ROTATION_WEIGHT_M,
                       "ikPositionToleranceM": IK_POSITION_TOL, "ikOrientationToleranceRad": IK_ORIENTATION_TOL,
                       "trackingPositionBoundM": .010, "trackingOrientationBoundRad": .035,
                       "minimumClearanceBoundM": .010, "minimumJointMarginRad": .015,
                       "cargoPlacementBoundM": .010, "collisionSampleDtS": DT,
                       "attachCenterBoundM": .005, "attachJawOpeningBoundM": .008,
                       "clearanceScope": "Named obstacle vs arm and gripper geoms at each tick, plus conservative cargo sphere swept along linear center interpolation between ticks while carried. Positive capsule/box distance is clearance and a negative distance is penetration.",
                       "selfCollisionPairs": SELF_PAIRS,
                       "selfCollisionOmissions": "The base/upper and upper/fore links meet at their joints. The wrist shell and stem start at the forearm tip. Internal pairs among shell, stem, tip and jaws are fixed or vary only with jaw opening. Gripper-to-cargo contact is intentional under the attachment model. No robot-to-cargo pinch/contact test is performed.",
                       "selfCollisionProbe": self_probe,
                       # Jaw slide positions are nonnegative, so the minimum
                       # lateral center offset is 32 mm. Subtract each pair's
                       # capsule/sphere radii for the model-defined gap.
                       "internalClearanceBoundsM": {"toolStemToFinger": .004, "toolTipToFinger": .008,
                                                    "betweenFingers": CLOSED},
                       "floorScope": "Reference plane world Z = 0; checked against every robot geom except the fixed base link plus the enclosing sphere of the carried object. Robot checks are sampled, and the cargo uses linear center interpolation. The plane is a geometric query and is not a dynamics contact geom.",
                       "attachmentModel": "Tool-frame pose is captured at attach and held rigidly until release. Cargo mass, friction and free-body dynamics are omitted. The object stays at its release pose.",
                       "controlLaw": "Joint-space torque PD plus MuJoCo bias and viscous damping feedforward. Each torque is clamped to ±30 N·m. MuJoCo position actuators drive the jaws."},
        "scenarios": {"direct": direct, "detour": detour, "pickPlace": pick_place},
    }
    output = Path(__file__).resolve().parents[1] / "web/lectures/data/six-task.json"
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n",
                      encoding="utf-8")
    for name, replay in data["scenarios"].items():
        print(name, replay["metrics"])


if __name__ == "__main__":
    main()
