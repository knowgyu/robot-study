from pathlib import Path

import gymnasium as gym
import gymnasium_robotics
import matplotlib.pyplot as plt
import numpy as np


def main() -> None:
    gym.register_envs(gymnasium_robotics)
    env = gym.make("FetchReachDense-v4", render_mode="rgb_array", max_episode_steps=50)

    try:
        observation, _ = env.reset(seed=0)
        before = env.render()
        initial_distance = np.linalg.norm(
            observation["desired_goal"] - observation["achieved_goal"]
        )
        distances = [initial_distance]

        for step in range(25):
            error = observation["desired_goal"] - observation["achieved_goal"]
            action = np.r_[np.clip(error / 0.05, -1.0, 1.0), 0.0].astype(np.float32)
            observation, reward, terminated, truncated, _ = env.step(action)
            distances.append(
                np.linalg.norm(
                    observation["desired_goal"] - observation["achieved_goal"]
                )
            )
            if terminated or truncated:
                break

        after = env.render()
        final_distance = np.linalg.norm(
            observation["desired_goal"] - observation["achieved_goal"]
        )
        output_dir = Path(__file__).parent
        plt.imsave(output_dir / "controller-before.png", before)
        plt.imsave(output_dir / "controller-after.png", after)
        plt.plot(distances)
        plt.xlabel("step")
        plt.ylabel("distance (m)")
        plt.title("FetchReach goal distance")
        plt.tight_layout()
        plt.savefig(output_dir / "controller-distance.png")
        plt.close()

        assert final_distance < initial_distance
        assert distances[-1] == final_distance
        assert np.isclose(reward, -final_distance)
        print("steps:", step + 1)
        print("initial distance:", initial_distance)
        print("final distance:", final_distance)
        print("final reward:", reward)
        print("improved:", final_distance < initial_distance)
    finally:
        env.close()


if __name__ == "__main__":
    main()
