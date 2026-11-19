from pathlib import Path

import gymnasium as gym
import gymnasium_robotics
import matplotlib.pyplot as plt


def main() -> None:
    gym.register_envs(gymnasium_robotics)
    env = gym.make("FetchReach-v4", render_mode="rgb_array")

    try:
        observation, _ = env.reset(seed=0)
        frame = env.render()
        output = Path(__file__).with_name("first-frame.png")
        plt.imsave(output, frame)

        for _ in range(10):
            observation, reward, terminated, truncated, _ = env.step(
                env.action_space.sample()
            )
            if terminated or truncated:
                observation, _ = env.reset()

        assert {"observation", "achieved_goal", "desired_goal"} <= set(observation)
        assert env.action_space.shape == (4,)
        assert frame.ndim == 3 and frame.shape[-1] == 3

        print("observation:", list(observation))
        print("action space:", env.action_space)
        print("reward:", reward)
        print("frame:", frame.shape, frame.dtype)
        print("saved:", output)
    finally:
        env.close()


if __name__ == "__main__":
    main()
