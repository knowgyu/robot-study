# 로봇 실습

관절각으로 팔 끝을 찾는 순기구학부터, 6축 로봇팔이 공구 방향을 유지하며 장애물을 피하는 경로 계획까지 공부하는 한 학기 분량의 프로젝트입니다. 웹 실습에서는 수식과 로봇 움직임을 함께 보고, Python 실습에서는 MuJoCo로 토크를 가했을 때 팔이 어떻게 움직이는지 확인합니다.

## 바로 시작하기

저장소를 내려받아 [robot-lab-preview.html](robot-lab-preview.html)을 브라우저에서 엽니다. Windows Chrome에서 WSL이나 서버를 실행할 필요 없이 열 수 있습니다. HTML 안에 프로그램과 수식 글꼴이 들어 있습니다. 화면은 다크 모드로 열립니다. 마우스로 3D 시점을 돌리거나 **옆면 도식**에서 각도와 거리의 기준을 확인할 수 있습니다.

1. **순기구학(FK)**에서 어깨각을 30°로 바꿉니다. 팔꿈치각을 그대로 둬도 아래팔의 방향이 왜 바뀌는지 확인합니다. 마지막 단계에서는 베이스를 90° 돌리기 전후의 `x`, `y`, `z`를 비교합니다.
2. **역기구학(IK)**에서 목표점을 옮깁니다. 같은 점에 닿는 두 자세의 관절각을 비교한 뒤 팔을 다 펴도 닿지 않는 점을 넣어 봅니다. 이 단원은 베이스를 고정하고 한 평면에서 위치를 풉니다.

저장소 루트에서 PowerShell로 Windows Chrome을 열 수도 있습니다.

```powershell
$preview = [uri](Resolve-Path .\robot-lab-preview.html).Path
Start-Process "$env:ProgramFiles\Google\Chrome\Application\chrome.exe" -ArgumentList $preview.AbsoluteUri
```

웹의 3D 팔은 관절각으로 계산한 자세를 그립니다. 토크, 중력, 관성에 따른 움직임은 아래 MuJoCo 실습에서 다룹니다.

## 학습 순서

| 순서 | 실습 | 진행 상태 |
| --- | --- | --- |
| 1. 기구학 | 어깨·팔꿈치·베이스의 각도에서 팔 끝 좌표를 구하고, 평면 IK의 두 해와 도달 범위를 비교합니다. | 웹 실습 가능. Python에서는 3축 `x, y, z` 목표 추종까지 준비했습니다. |
| 2. 구동과 제어 | 1축에서 일정 토크를 가한 뒤, 관절의 목표각과 실제각을 비교합니다. P·PD·PID를 바꿔 가며 오차와 토크 제한을 봅니다. | 일정 토크를 가하는 1축과 위치 제어를 쓰는 3축 Python 예제가 있습니다. 제어기 비교와 웹 그래프는 예정입니다. |
| 3. 센서와 보정 | 엔코더 카운트를 각도로 바꿉니다. 영점, 양자화, 지연, 결측을 넣고 참값·측정값·추정값을 비교합니다. 필터의 지연과 감속기 백래시도 다룹니다. | 예정 |
| 4. 6축 자세와 경로 계획 | 위치와 공구 방향을 지정하고, 직선 이동이 어디서 충돌하는지 확인합니다. 우회 경로의 방향 오차와 실행 중 추종 오차를 따로 봅니다. | 예정 |
| 5. 제조 공정 예제 | 위치를 아는 물체를 집어 옮기고, 설비 투입·회수와 공구 방향을 유지하는 경로 추종으로 이어갑니다. 포인트클라우드는 준비된 입력으로 쓰는 확장 실습입니다. | 예정 |

주 교재는 [Modern Robotics](https://modernrobotics.northwestern.edu/nu-gm-book-resource/)입니다. [학습 계획](LEARNING_PLAN.md)에 단원별 개념과 참고 자료, [웹 실습 설계](WEB_LAB_DESIGN.md)에 화면 구성과 구현·검증 순서를 정리했습니다. [실험 기록](LEARNING_LOG.md)에서는 먼저 진행한 FetchReach 실험과 결과 그래프를 볼 수 있습니다. LeRobot과 VLA는 기본 제어와 작업 실습을 마친 뒤 이어갈 주제입니다.

## MuJoCo 실습

저장소 루트에서 Python 가상환경을 만들고 아래 예제를 실행합니다. `--headless`를 빼면 MuJoCo 3D 뷰어가 열립니다.

### Windows PowerShell

Python 3.12로 확인했습니다. 먼저 두 예제를 창 없이 실행합니다. 1축 그래프는 Windows 임시 폴더의 `one-joint.png`에 저장됩니다.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install mujoco==3.13.0 numpy==2.5.3 matplotlib==3.11.2
.\.venv\Scripts\python.exe 03_one_joint_open_loop.py --headless --torque 1.2 --plot (Join-Path $env:TEMP 'one-joint.png')
.\.venv\Scripts\python.exe 04_three_joint_ik.py --headless --xyz 0.35 0.16 0.70
```

아래 명령은 하나씩 실행합니다. 다음 명령을 실행하기 전에 열린 뷰어를 닫습니다.

```powershell
.\.venv\Scripts\python.exe 03_one_joint_open_loop.py --torque 1.2
.\.venv\Scripts\python.exe 04_three_joint_ik.py --xyz 0.35 0.16 0.70
```

### WSL 또는 Linux

WSL에서 뷰어를 띄울 때는 WSLg가 필요합니다.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install mujoco==3.13.0 numpy==2.5.3 matplotlib==3.11.2
python 03_one_joint_open_loop.py --headless --torque 1.2 --plot /tmp/one-joint.png
python 04_three_joint_ik.py --headless --xyz 0.35 0.16 0.70
```

- [03. 1축 개루프](03_one_joint_open_loop.py)에서 토크를 바꾸고 각도와 각속도의 변화를 봅니다.
- [04. 3축 IK 추종](04_three_joint_ik.py)에서 `x, y, z` 목표를 입력하고 FK로 구한 위치와 MuJoCo에서 움직인 팔 끝의 위치를 비교합니다.
- [01. FetchReach 실행](01_fetch_reach_smoke.py)과 [02. FetchReach 제어](02_fetch_reach_controller.py)에 필요한 Gymnasium Robotics 설치 방법은 [실험 기록](LEARNING_LOG.md)에 있습니다.

## 웹 소스 수정하기

Node.js 24에서 아래 명령을 실행합니다. `npm run dev`로 개발 화면을 열 수 있습니다. `npm run build`는 저장소 루트의 `robot-lab-preview.html`을 갱신합니다.

### Windows PowerShell

```powershell
Set-Location web
node --version
npm.cmd ci
npm.cmd test
npm.cmd run build
```

### WSL 또는 Linux

```bash
cd web
npm ci
npm test
npm run build
```

[수업 화면](web/src.jsx)은 React와 Astryx로 구성하고, 수식은 KaTeX로 그립니다. [3D 로봇팔](web/robot-scene.jsx)은 Three.js로 그리며, 옆면과 위에서 본 도식은 Canvas를 씁니다. 두 화면 모두 같은 [기구학 계산](web/kinematics.js)을 사용합니다.
