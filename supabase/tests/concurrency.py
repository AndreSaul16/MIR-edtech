"""Development database only. Uses psql and PG* environment variables, no dependencies."""

from concurrent.futures import ThreadPoolExecutor
import subprocess
import uuid


def sql(statement: str) -> str:
    result = subprocess.run(
        ["psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1"],
        input=statement,
        text=True,
        capture_output=True,
        check=False,
    )
    if result.returncode:
        raise RuntimeError(result.stderr)
    return result.stdout.strip()


def main() -> None:
    user_id = str(uuid.uuid4())
    sql(f"insert into auth.users (id) values ('{user_id}');")
    try:
        def reserve(_: int) -> int:
            return int(sql(
                "set role service_role; "
                f"select restantes from public.tutor_reservar('{user_id}', 40);"
            ))

        with ThreadPoolExecutor(max_workers=16) as pool:
            results = list(pool.map(reserve, range(80)))
        assert sorted(value for value in results if value >= 0) == list(range(40)), results
        assert results.count(-1) == 40, results

        def log_tokens(_: int) -> None:
            sql(
                "set role service_role; "
                f"select public.tutor_registrar_tokens('{user_id}', "
                "(now() at time zone 'UTC')::date, 1, 2);"
            )

        with ThreadPoolExecutor(max_workers=16) as pool:
            list(pool.map(log_tokens, range(40)))
        totals = sql(
            "select mensajes || ',' || tokens_in || ',' || tokens_out "
            f"from public.tutor_uso where user_id = '{user_id}';"
        )
        assert totals == "40,40,80", totals
        print("PASS: 80 concurrent requests → 40 accepted, 40 denied; token totals 40/80.")
    finally:
        sql(
            f"delete from public.tutor_uso where user_id = '{user_id}'; "
            f"delete from auth.users where id = '{user_id}';"
        )


if __name__ == "__main__":
    main()
