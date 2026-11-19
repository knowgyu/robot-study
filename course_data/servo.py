"""Generate the offline servo lecture traces from the one-joint MuJoCo model.

Run from the repository root with .venv/Scripts/python.exe course_data/servo.py.
"""

import json
import math
from pathlib import Path
import runpy
from xml.etree import ElementTree

import mujoco
import numpy as np


ROOT = Path(__file__).resolve().parents[1]
ARM = runpy.run_path(str(ROOT / "03_one_joint_open_loop.py"))["ARM"]
SAMPLE_STRIDE = 10
LOADS = (0, 0.1, 0.2)
KP_VALUES = (2, 4, 6, 8)
KD_VALUES = (0.1, 0.25, 0.5, 0.8)
TARGETS = {"hold": [(0, 35)], "step": [(0, 0), (0.4, 30)],
           "pid": [(0, 0), (0.4, 55), (0.72, 15)]}


def arm_model(payload):
    xml = ElementTree.fromstring(ARM)
    if payload:
        ElementTree.SubElement(xml.find("worldbody/body"), "geom", {
            "type": "sphere", "pos": "0.4 0 0", "size": "0.025",
            "mass": str(payload), "contype": "0", "conaffinity": "0",
        })
    return mujoco.MjModel.from_xml_string(ElementTree.tostring(xml, encoding="unicode"))


def simulate(experiment, payload, *, duration=4, kp=0, kd=0, ki=0,
             gravity=False, constant=None, antiwindup=False):
    model = arm_model(payload)
    state = mujoco.MjData(model)
    dt = model.opt.timestep
    lower, upper = model.actuator_ctrlrange[0]
    if experiment == "hold":
        state.qpos[0] = math.radians(35)
    integral = 0.0
    samples = []
    target_history, angle_history, applied_history, command_history = [], [], [], []
    targets_by_tick = {round(time / dt): angle for time, angle in TARGETS[experiment]}
    for tick in range(round(duration / dt) + 1):
        mujoco.mj_step1(model, state)
        angle, velocity = state.qpos[0], state.qvel[0]
        if tick in targets_by_tick:
            target = targets_by_tick[tick]
        error = math.radians(target) - angle
        bias = state.qfrc_bias[0] if gravity else 0
        command = (bias + kp * error - kd * velocity + ki * integral
                   if constant is None else constant)
        applied = float(np.clip(command, lower, upper))
        state.ctrl[0] = applied
        mujoco.mj_step2(model, state)
        # mj_step2 computes qfrc_actuator before integrating the saved pose.
        actual_torque = float(state.qfrc_actuator[0])
        assert math.isclose(actual_torque, applied, abs_tol=1e-12)
        angle_deg = math.degrees(angle)
        if tick % SAMPLE_STRIDE == 0:
            samples.append([round(angle_deg, 3), round(actual_torque, 4), round(command, 4)])
        target_history.append(target)
        angle_history.append(angle_deg)
        applied_history.append(actual_torque)
        command_history.append(float(command))
        # Update the integrator for the next control cycle. Integration toward
        # the allowed range remains active even while the motor is saturated.
        pushing_past_limit = (command >= upper and error > 0) or (command <= lower and error < 0)
        if ki and (not antiwindup or not pushing_past_limit):
            integral += error * dt

    angles = np.asarray(angle_history)
    targets = np.asarray(target_history)
    errors = targets - angles
    after_step = slice(round(0.4 / dt), None)
    outside_band = np.flatnonzero(np.abs(errors[after_step]) > 1)
    if not len(outside_band):
        settling = 0
    elif outside_band[-1] == len(errors[after_step]) - 1:
        settling = None
    else:
        settling = round(float((outside_band[-1] + 1) * dt), 3)
    clipped = np.abs(np.asarray(command_history[:-1]) - applied_history[:-1]) > 1e-10
    metrics = {
        "finalError": round(float(errors[-1]), 3),
        "peakAngle": round(float(max(angles)), 3),
        "overshoot": round(float(max(0, max(angles[after_step] - targets[after_step]))), 3),
        "settlingTime": settling,
        "clippedTime": round(float(np.count_nonzero(clipped) * dt), 3),
    }
    if experiment == "pid":
        down_tick = round(TARGETS["pid"][-1][0] / dt)
        first_nonpositive = np.flatnonzero(np.asarray(applied_history[down_tick:]) <= 0)[0]
        metrics["brakingDelay"] = round(float(first_nonpositive * dt), 3)
    return {"samples": samples, "metrics": metrics}


def generate():
    nominal_model = arm_model(0)
    nominal_state = mujoco.MjData(nominal_model)
    mujoco.mj_forward(nominal_model, nominal_state)
    nominal_torque = float(nominal_state.qfrc_bias[0])
    return {
        "samplePeriod": nominal_model.opt.timestep * SAMPLE_STRIDE,
        "nominalTorque": round(nominal_torque, 4),
        "targets": TARGETS,
        "hold": {
            str(round(payload * 1000)): {
                "constant": simulate("hold", payload, constant=nominal_torque),
                "gravity": simulate("hold", payload, gravity=True),
            } for payload in LOADS
        },
        "feedback": {
            name: {
                "p": simulate("step", 0.1, kp=4, gravity=gravity),
                "pd": simulate("step", 0.1, kp=4, kd=0.5, gravity=gravity),
            } for name, gravity in (("off", False), ("on", True))
        },
        "pid": {
            "plain": simulate("pid", 0.15, kp=6, kd=0.3, ki=16, gravity=True),
            "guarded": simulate("pid", 0.15, kp=6, kd=0.3, ki=16, gravity=True, antiwindup=True),
        },
        "tuning": {
            f"{kp}/{kd}": simulate("step", 0.1, kp=kp, kd=kd, gravity=True)
            for kp in KP_VALUES for kd in KD_VALUES
        },
    }


if __name__ == "__main__":
    destination = ROOT / "web/lectures/data/servo.json"
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(generate(), separators=(",", ":")) + "\n", encoding="utf-8")
