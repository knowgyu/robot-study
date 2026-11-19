"""Move a 3-axis arm to a Cartesian position using geometric IK and joint PD."""

import argparse
from math import atan2, cos, hypot, sin

import mujoco
import numpy as np


BASE_HEIGHT = 0.45
UPPER_ARM = 0.32
FOREARM = 0.27
DEFAULT_GOAL = (0.35, 0.20, 0.55)

ARM = f"""
<mujoco model="three_joint_ik">
  <option timestep="0.002"/>
  <statistic center="0.2 0.05 0.45" extent="0.68"/>
  <visual><global azimuth="125" elevation="-22"/></visual>
  <default>
    <joint damping="0.08" armature="0.015"/>
    <geom contype="0" conaffinity="0"/>
    <motor ctrllimited="true" ctrlrange="-4 4"/>
  </default>
  <worldbody>
    <light pos="0 0 2"/>
    <geom type="plane" size="1 1 0.1" rgba="0.2 0.23 0.27 1"/>
    <geom type="cylinder" pos="0 0 {BASE_HEIGHT / 2}"
          size="0.055 {BASE_HEIGHT / 2}"/>
    <site name="goal" size="0.026" rgba="1 0.45 0.1 0.65"/>
    <body pos="0 0 {BASE_HEIGHT}">
      <joint name="base" axis="0 0 1" range="-180 180"/>
      <geom type="sphere" size="0.049" mass="0.15"/>
      <body>
        <joint name="shoulder" axis="0 -1 0" range="-150 150"/>
        <geom type="capsule" fromto="0 0 0 {UPPER_ARM} 0 0"
              size="0.035" mass="0.45" rgba="0.25 0.63 0.94 1"/>
        <body pos="{UPPER_ARM} 0 0">
          <joint name="elbow" axis="0 -1 0" range="-165 165"/>
          <geom type="capsule" fromto="0 0 0 {FOREARM} 0 0"
                size="0.028" mass="0.25" rgba="0.25 0.73 0.87 1"/>
          <site name="tip" pos="{FOREARM} 0 0" size="0.014" rgba="0.3 1 0.5 1"/>
        </body>
      </body>
    </body>
  </worldbody>
  <actuator>
    <motor joint="base"/>
    <motor joint="shoulder"/>
    <motor joint="elbow"/>
  </actuator>
</mujoco>
"""


def forward_kinematics(angles):
    yaw, shoulder, elbow = angles
    radius = UPPER_ARM * cos(shoulder) + FOREARM * cos(shoulder + elbow)
    height = BASE_HEIGHT + UPPER_ARM * sin(shoulder) + FOREARM * sin(shoulder + elbow)
    return np.array([radius * cos(yaw), radius * sin(yaw), height])


def inverse_kinematics(goal):
    x, y, z = goal
    radius, height = hypot(x, y), z - BASE_HEIGHT
    distance = hypot(radius, height)
    if not abs(UPPER_ARM - FOREARM) - 1e-12 <= distance <= UPPER_ARM + FOREARM + 1e-12:
        raise ValueError("target is outside the arm's geometric reach")

    # Yaw selects a vertical plane. The two links make a triangle in that plane.
    cos_elbow = (distance**2 - UPPER_ARM**2 - FOREARM**2) / (2 * UPPER_ARM * FOREARM)
    elbow = float(np.arccos(np.clip(cos_elbow, -1, 1)))
    shoulder = atan2(height, radius) - atan2(FOREARM * sin(elbow), UPPER_ARM + FOREARM * cos(elbow))
    # shortcut: use the positive elbow solution, add the second branch to explore alternate poses.
    return np.array([atan2(y, x), shoulder, elbow])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--xyz", type=float, nargs=3, default=DEFAULT_GOAL, help="target position in metres")
    parser.add_argument("--headless", action="store_true", help="run for four simulated seconds without a window")
    args = parser.parse_args()

    model = mujoco.MjModel.from_xml_string(ARM)
    data = mujoco.MjData(model)
    goal = np.asarray(args.xyz)
    try:
        angles = inverse_kinematics(goal)
    except ValueError as error:
        parser.error(str(error))
    if np.any(angles < model.jnt_range[:, 0]) or np.any(angles > model.jnt_range[:, 1]):
        parser.error("the selected IK solution exceeds the joint limits")
    np.testing.assert_allclose(forward_kinematics(angles), goal, atol=1e-9)
    model.site("goal").pos[:] = goal

    def control(_model, state):
        error = angles - state.qpos
        # qfrc_bias uses the simulator model for gravity and velocity compensation.
        state.ctrl[:] = 16.0 * error - 2.0 * state.qvel + state.qfrc_bias

    print("Goal xyz (m):", goal.round(4), flush=True)
    print("IK angles (deg):", np.degrees(angles).round(2), flush=True)
    mujoco.set_mjcb_control(control)
    try:
        if args.headless:
            mujoco.mj_step(model, data, nstep=2000)
            mujoco.mj_forward(model, data)
        else:
            from mujoco import viewer

            viewer.launch(model, data)
    finally:
        mujoco.set_mjcb_control(None)
    tip = data.site("tip").xpos
    print("Tip xyz (m):", tip.round(4))
    print(f"Position error: {np.linalg.norm(tip - goal) * 1000:.2f} mm")


if __name__ == "__main__":
    main()
