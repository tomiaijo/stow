from stow_worker.supabase_client import SupabaseWorkerClient


def test_from_env_loads_worker_dotenv_from_current_directory(monkeypatch, tmp_path) -> None:
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_SERVICE_ROLE_KEY", raising=False)
    monkeypatch.chdir(tmp_path)
    (tmp_path / ".env").write_text(
        "SUPABASE_URL=http://127.0.0.1:56321\n"
        "SUPABASE_SERVICE_ROLE_KEY=local-service-key\n",
        encoding="utf-8",
    )

    client = SupabaseWorkerClient.from_env()

    assert client.supabase_url == "http://127.0.0.1:56321"
    assert client.service_role_key == "local-service-key"


def test_from_env_falls_back_to_web_env_local(monkeypatch, tmp_path) -> None:
    monkeypatch.delenv("NEXT_PUBLIC_SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_SERVICE_ROLE_KEY", raising=False)
    worker_dir = tmp_path / "services" / "worker"
    web_dir = tmp_path / "apps" / "web"
    worker_dir.mkdir(parents=True)
    web_dir.mkdir(parents=True)
    monkeypatch.chdir(worker_dir)
    (web_dir / ".env.local").write_text(
        "NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:56321\n"
        "SUPABASE_SERVICE_ROLE_KEY=local-service-key\n",
        encoding="utf-8",
    )

    client = SupabaseWorkerClient.from_env()

    assert client.supabase_url == "http://127.0.0.1:56321"
    assert client.service_role_key == "local-service-key"
