"""Apply a constant torque to a simulated arm and observe its motion."""

import argparse
from pathlib import Path

import mujoco
import numpy as np


ARM = """
<mujoco model="one_joint_arm">
  <compiler angle="degree"/>
  <statistic center="0.1 0 0.55" extent="0.7"/>
  <visual><global azimuth="110" elevation="-15"/></visual>
  <option timestep="0.002" gravity="0 0 -9.81"/>
  <worldbody>
    <light pos="0 0 2"/>
    <geom type="plane" size="1 1 0.1" rgba="0.2 0.25 0.3 1"/>
    <!-- Visual mount. The hinge limit defines the available travel. -->
    <geom type="cylinder" pos="0 0 0.35" size="0.045 0.35"
          contype="0" conaffinity="0"/>
    <body pos="0 0 0.7">
      <joint name="shoulder" type="hinge" axis="0 -1 0"
             range="-85 85" damping="0.12"/>
      <geom type="capsule" fromto="0 0 0 0.4 0 0" size="0.03"
            mass="0.4" rgba="0.2 0.65 0.95 1"/>
    </body>
  </worldbody>
  <actuator>
    <motor joint="shoulder" gear="1" ctrllimited="true" ctrlrange="-2 2"/>
  </actuator>
</mujoco>
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--torque", type=float, default=1.2, help="constant torque (N m)")
    parser.add_argument("--headless", action="store_true", help="skip the 3D window")
    parser.add_argument("--plot", type=Path, help="save angle, velocity and torque as a PNG")
    args = parser.parse_args()
    if not -2 <= args.torque <= 2:
        parser.error("--torque must be between -2 and 2 N m")

    model = mujoco.MjModel.from_xml_string(ARM)
    data = mujoco.MjData(model)
    data.ctrl[0] = args.torque  # Open loop: no measurement changes this command.
    if args.headless or args.plot:
        samples = [(data.time, data.qpos[0], data.qvel[0])]
        for _ in range(200):
            mujoco.mj_step(model, data, nstep=10)
            samples.append((data.time, data.qpos[0], data.qvel[0]))
        time, angle, speed = np.asarray(samples).T
        print(f"t={time[-1]:.2f} s, torque={args.torque:+.2f} N m, "
              f"angle={np.degrees(angle[-1]):+.1f} deg")

    if args.plot:
        import matplotlib

        matplotlib.use("Agg")
        import matplotlib.pyplot as plt

        fig, axes = plt.subplots(3, 1, sharex=True, figsize=(7, 6), layout="constrained")
        axes[0].plot(time, np.degrees(angle))
        axes[0].set_ylabel("Angle (deg)")
        axes[1].plot(time, np.degrees(speed))
        axes[1].set_ylabel("Speed (deg/s)")
        axes[2].plot(time, np.full_like(time, args.torque))
        axes[2].set_ylabel("Torque (N m)")
        axes[2].set_xlabel("Simulation time (s)")
        fig.savefig(args.plot)

    if not args.headless:
        from mujoco import viewer

        mujoco.mj_resetData(model, data)
        data.ctrl[0] = args.torque
        viewer.launch(model, data)


if __name__ == "__main__":
    main()
