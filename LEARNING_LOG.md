# Robot Study 학습 기록

## 2026-09-17 — 첫 MuJoCo 로봇 환경 실행

### 목표

하드웨어 없이 로봇팔 시뮬레이터의 관찰(observation), 행동(action), 보상(reward), 렌더링 흐름을 한 번 실행합니다.

이번 단계에서는 강화학습 알고리즘을 넣지 않고, 무작위 행동을 10번 실행하는 데 집중합니다.

### 환경

- 작업 디렉터리: `/home/knowgyu/workspace/robot-study`
- Python: `3.12.3`
- 가상 환경: `.venv-xpu`
- `gymnasium`: `1.3.0`
- `gymnasium-robotics`: `1.4.2` 기반 수정 소스
- `mujoco`: `3.13.0`
- `numpy`: `2.5.3`
- `matplotlib`: `3.11.2`
- 시스템 `apt`: 이번 단계에서는 변경하지 않았습니다.

Python 패키지는 저장소 안의 가상 환경에만 설치했습니다. Docker, Conda, ROS 2는 아직 필요하지 않습니다.

### 첫 번째 실패: `FetchReach-v3`

처음에는 다음 환경을 사용했습니다.

```python
gym.make("FetchReach-v3", render_mode="rgb_array")
```

`FetchReach-v3`는 더 이상 사용하지 않는 버전이어서 `DeprecatedEnv` 예외가 발생했습니다. 현재 등록된 버전인 `FetchReach-v4`로 변경했습니다.

### 두 번째 실패: 관절 타입 비교

`FetchReach-v4`로 변경한 뒤에는 다음 예외가 발생했습니다.

```text
AssertionError
gymnasium_robotics/utils/mujoco_utils.py:142
```

실제 설치 버전과 관절 타입을 확인한 결과, 현재 조합에서 MuJoCo는 관절 타입을 `numpy.int32`로 반환했습니다. `gymnasium-robotics==1.4.2`의 코드는 이 값을 MuJoCo enum tuple과 직접 비교하고 있어 Fetch 환경 초기화에 실패했습니다.

수정된 소스는 관절 타입을 먼저 `int(...)`로 변환합니다. PyPI의 최신 릴리스가 아직 `1.4.2`이므로, 수정된 GitHub 소스를 가상 환경에 설치했습니다. 일반적인 `-U` 설치만으로는 기존과 같은 버전 번호로 판단되어 소스가 교체되지 않았고, `--force-reinstall`을 추가해야 했습니다. 설치 결과는 커밋 `4d1ebecbc6436806cfbc0e42ebc36f594d05844e`였습니다.

```bash
source .venv-xpu/bin/activate
python -m pip install -U --force-reinstall --no-deps \
  "git+https://github.com/Farama-Foundation/Gymnasium-Robotics.git"
```

나중에 같은 소스를 다시 설치할 때는 다음처럼 커밋을 고정합니다.

```bash
python -m pip install -U --force-reinstall --no-deps \
  "git+https://github.com/Farama-Foundation/Gymnasium-Robotics.git@4d1ebecbc6436806cfbc0e42ebc36f594d05844e"
```

`AdroitHand...` 보상 함수에 관한 경고도 출력되지만, 이번에 사용하는 `FetchReach`의 실패 원인은 아닙니다.

### 성공한 실행

재현 가능한 실행 파일은 [`01_fetch_reach_smoke.py`](01_fetch_reach_smoke.py)입니다.

```bash
source .venv-xpu/bin/activate
python 01_fetch_reach_smoke.py
```

실행 결과:

```text
observation: ['observation', 'achieved_goal', 'desired_goal']
action space: Box(-1.0, 1.0, (4,), float32)
reward: -1.0
frame: (480, 480, 3) uint8
saved: /home/knowgyu/workspace/robot-study/first-frame.png
```

![FetchReach 첫 렌더링](first-frame.png)

### 이번 실행에서 확인한 것

- 환경은 목표를 포함한 딕셔너리 형태의 관찰을 제공합니다.
- 행동 공간은 4차원 연속값이며 각 값의 의미는 다음 단계에서 소스와 환경 동작을 확인합니다.
- 무작위 행동만으로는 목표에 도달하지 못해 보상은 `-1.0`이었습니다.
- `render_mode="rgb_array"`를 사용하면 창을 띄우지 않고 이미지로 결과를 확인할 수 있습니다.

### 다음 단계

다음에는 무작위 행동을 제거하고 `desired_goal`과 현재 손 위치의 차이를 이용해 손을 목표 쪽으로 움직이는 간단한 제어기를 작성합니다. 그 뒤 거리와 보상이 실제로 개선되는지 확인합니다.

강화학습, 카메라 입력, Panda/Franka, ROS 2는 이 관찰-행동-평가 흐름이 이해된 뒤 추가합니다.

## 2026-09-17 — 첫 번째 제어기

### 목표

무작위 행동 대신 목표 위치와 현재 손 위치의 차이를 이용해 손을 목표 쪽으로 움직입니다. 아직 강화학습은 사용하지 않습니다.

### 환경의 action 의미 확인

`FetchReach-v4`의 action은 4차원 연속값입니다.

- 앞의 3개 값: 손의 x, y, z 방향 이동량
- 마지막 값: 그리퍼 제어값이지만, Reach 과제에는 조작할 물체가 없어 사용하지 않습니다.
- 환경 내부에서 앞의 3개 값에 `0.05`를 곱해 최대 이동량을 제한합니다.

따라서 다음과 같은 비례 제어기를 사용했습니다.

```python
error = desired_goal - achieved_goal
action[:3] = clip(error / 0.05, -1, 1)
action[3] = 0
```

거리를 직접 확인하기 위해 보상이 거리의 음수인 `FetchReachDense-v4`를 사용했습니다. 목표에 가까워질수록 거리는 작아지고 보상은 `0`에 가까워집니다.

### 성공한 실행

```bash
source .venv-xpu/bin/activate
python 02_fetch_reach_controller.py
```

실행 결과:

```text
steps: 25
initial distance: 0.1594421888404623
final distance: 0.021151746202877297
final reward: -0.021151746202877297
improved: True
```

거리 약 `0.1594 m`에서 약 `0.0212 m`로 줄었습니다. 환경의 성공 기준인 `0.05 m`보다 가까운 위치입니다.

![제어 전](controller-before.png)
![제어 후](controller-after.png)

거리 변화도 `controller-distance.png`로 저장했습니다. 제어기가 매 step마다 계산한 오차를 줄이는지 그래프로 확인할 수 있습니다.

![거리 변화](controller-distance.png)

### 이번 단계에서 확인한 것

- action을 무작위로 고르지 않고도 목표를 향해 움직일 수 있습니다.
- `desired_goal`과 `achieved_goal`은 단순한 제어기의 입력으로 바로 사용할 수 있습니다.
- dense reward는 제어기가 좋아지고 있는지 수치로 확인하기 쉽습니다.
- 이 제어기는 환경이 내부적으로 제공하는 Cartesian 제어를 사용하므로, 아직 로봇팔의 관절별 FK/IK를 직접 구현한 것은 아닙니다.

### 다음 단계

다음에는 한 번의 실행에서 거리 변화를 기록하고, 목표에 가까워지는 과정을 그래프로 확인합니다. 그 후 같은 원리를 관절 위치와 FK/IK 개념으로 연결합니다.

## 2026-11-19 — 1축 개루프, 3축 추종, 웹 기구학

[1축 개루프](03_one_joint_open_loop.py)에서 일정한 토크를 가하고 각도와 각속도를 기록했습니다. `+1.20 N·m`를 가한 예제는 시뮬레이션 4초 뒤 `+85.1°`를 기록했습니다. [토크·각도·각속도 그래프](one-joint-torque.png)

[3축 추종](04_three_joint_ik.py)에서 목표 `(0.35, 0.16, 0.70) m`에 필요한 관절각을 기하학으로 구했습니다. 시뮬레이터 모델의 보상 항과 관절 PD로 4초간 구동한 뒤, 팔 끝의 위치 오차는 스크립트의 표시 정밀도에서 `0.00 mm`였습니다. 이 예제는 시뮬레이터가 제공하는 관절 상태를 제어에 씁니다.

[웹 기구학 실습](robot-lab-preview.html)에는 FK 세 단계와 평면 IK 세 단계를 넣었습니다. 베이스를 90° 돌리면 `x`, `y`가 바뀌고 `z`가 유지되는 것과, 같은 목표점에 닿는 두 IK 자세를 비교할 수 있습니다. 다음 제어 실습에서는 관절별 목표각, 실제각, 토크를 시간에 따라 비교합니다.
