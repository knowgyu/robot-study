"""Rebuild offline feedback-delay traces with MuJoCo from the repository root."""

import json
import math

import mujoco

from servo import ROOT, arm_model


ENCODER_STEP_DEG = 0.05
PAYLOAD_KG = 0.1
KP = 12
KD = 0.4
STEP_MS = 100
TARGET_DEG = 30
DURATION_MS = 1600
DELAYS_MS = (0, 10, 40)


def simulate(model, delay_steps, bias_at_zero):
    state = mujoco.MjData(model)
    dt = model.opt.timestep
    step_tick = round(STEP_MS / (1000 * dt))
    measurements = []
    angles = []
    torques = []
    for k in range(round(DURATION_MS / (1000 * dt)) + 1):
        angle_deg = math.degrees(state.qpos[0])
        measurements.append(math.floor(angle_deg / ENCODER_STEP_DEG + 0.5))
        j = k - delay_steps
        count = measurements[j] if j >= 0 else 0
        previous_count = measurements[j - 1] if j >= 1 else 0
        # Only the encoder FIFO and the reference enter the control law.
        q = math.radians(count * ENCODER_STEP_DEG)
        velocity = math.radians((count - previous_count) * ENCODER_STEP_DEG) / dt
        target = math.radians(TARGET_DEG if k >= step_tick else 0)
        torque = bias_at_zero * math.cos(q) + KP * (target - q) - KD * velocity
        mujoco.mj_step1(model, state)
        state.ctrl[0] = torque
        mujoco.mj_step2(model, state)
        actual_motor_torque = float(state.qfrc_actuator[0])
        assert math.isclose(actual_motor_torque, max(-2, min(2, torque)), abs_tol=1e-12)
        angles.append(angle_deg)
        torques.append(actual_motor_torque)

    overshoot = max(0, max(angles[step_tick:]) - TARGET_DEG)
    reverse_tick = next((k for k in range(step_tick, len(torques)) if torques[k] < 0), None)
    return {
        "samples": [[round(a, 4), c, round(u, 5)]
                    for a, c, u in zip(angles, measurements, torques, strict=True)],
        "overshootDeg": round(overshoot, 4),
        "reverseAfterStepMs": None if reverse_tick is None else round((reverse_tick - step_tick) * dt * 1000),
    }


def generate():
    model = arm_model(PAYLOAD_KG)
    home = mujoco.MjData(model)
    mujoco.mj_forward(model, home)
    bias_at_zero = float(home.qfrc_bias[0])
    sample_ms = round(model.opt.timestep * 1000)
    assert all(delay % sample_ms == 0 for delay in DELAYS_MS)
    return {
        "sampleMs": sample_ms, "stepMs": STEP_MS, "targetDeg": TARGET_DEG,
        "durationMs": DURATION_MS, "encoderStepDeg": ENCODER_STEP_DEG,
        "payloadKg": PAYLOAD_KG, "kp": KP, "kd": KD, "gravityBiasAtZero": bias_at_zero,
        "traces": {str(delay): simulate(model, delay // sample_ms, bias_at_zero) for delay in DELAYS_MS},
    }


if __name__ == "__main__":
    destination = ROOT / "web/lectures/data/delay.json"
    destination.write_text(json.dumps(generate(), separators=(",", ":")) + "\n", encoding="utf-8")
