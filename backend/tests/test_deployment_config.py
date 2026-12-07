"""部署产物守卫：compose 与镜像必须满足上线最低要求。

这些断言不是风格检查，而是把"漏了 restart / 把 dev server 当生产镜像 / 镜像里没有
dockerignore"这类会导致线上事故的配置固化下来。
"""

from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
COMPOSE = yaml.safe_load((ROOT / "docker-compose.yml").read_text(encoding="utf-8"))


def test_every_service_declares_a_restart_policy():
    missing = [name for name, spec in COMPOSE["services"].items() if "restart" not in spec]

    assert missing == []


def test_database_port_is_not_published_on_all_interfaces():
    for mapping in COMPOSE["services"]["postgres"].get("ports", []):
        assert str(mapping).startswith("127.0.0.1"), f"postgres 端口暴露到全网卡: {mapping}"


def test_no_weak_default_database_password():
    password = COMPOSE["services"]["postgres"]["environment"]["POSTGRES_PASSWORD"]

    assert "change-me" not in password
    assert ":?" in password, "数据库口令必须必填，缺失时 compose 应直接失败"


def test_api_requires_operator_credentials():
    environment = COMPOSE["services"]["backend"]["environment"]

    assert ":?" in environment["AUTH_USERNAME"]
    assert ":?" in environment["AUTH_PASSWORD"]
    assert ":?" in environment["RUNTIME_SECRET_KEY"]


def test_background_processes_get_credentials_too():
    """worker/scheduler 也要能解密运行时凭据，否则同步会失败。"""
    for name in ("worker", "scheduler", "maintenance"):
        assert ":?" in COMPOSE["services"][name]["environment"]["RUNTIME_SECRET_KEY"]


def test_api_healthcheck_does_not_wait_for_sibling_services():
    """/health/ready 要求 WORKER/SCHEDULER/MAINTENANCE 心跳，而这三个服务都
    depends_on backend: service_healthy —— 用它当容器探针会造成启动死锁，整栈起不来。
    因此容器探针只能用不依赖兄弟服务的 /health；readiness 留给外部编排与监控。"""
    command = " ".join(COMPOSE["services"]["backend"]["healthcheck"]["test"])

    assert "/health" in command
    assert "/health/ready" not in command


def test_dockerignore_exists_for_every_build_context():
    assert (ROOT / "backend" / ".dockerignore").is_file()
    assert (ROOT / "frontend" / ".dockerignore").is_file()


def test_frontend_image_is_a_static_build_not_a_dev_server():
    dockerfile = (ROOT / "frontend" / "Dockerfile").read_text(encoding="utf-8")

    assert "npm ci" in dockerfile
    assert "npm run build" in dockerfile
    assert "npm run dev" not in dockerfile
    assert dockerfile.count("\nFROM ") + dockerfile.startswith("FROM ") >= 2, "应为多阶段构建"


def test_api_trusts_proxy_headers_so_rate_limit_sees_the_client_ip():
    """经 nginx 反代后 request.client.host 全是 nginx 容器 IP；
    不信任 X-Forwarded-For 会让公开看板的按客户端限流退化成全局限流。"""
    dockerfile = (ROOT / "backend" / "Dockerfile").read_text(encoding="utf-8")
    cmd_lines = [line for line in dockerfile.splitlines() if "uvicorn" in line]

    assert cmd_lines, "应通过 uvicorn 启动"
    assert all("--proxy-headers" in line for line in cmd_lines), cmd_lines


def test_backend_image_installs_the_lock_without_resolving_transitives():
    dockerfile = (ROOT / "backend" / "Dockerfile").read_text(encoding="utf-8")
    lock_lines = [
        line
        for line in dockerfile.splitlines()
        if "requirements.lock.txt" in line and "pip install" in line
    ]

    assert lock_lines, "镜像应使用 requirements.lock.txt"
    # lock 已含全部传递依赖，--no-deps 必须作用在 lock 安装那一行，
    # 否则 pip 会重新解析并可能装入锁文件之外的版本。
    assert all("--no-deps" in line for line in lock_lines), lock_lines
