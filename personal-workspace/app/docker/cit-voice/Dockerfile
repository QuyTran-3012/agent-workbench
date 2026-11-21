FROM ghcr.io/astral-sh/uv:0.6.5-python3.12-bookworm-slim

ARG HOST_UID=1000
ARG HOST_GID=1000

RUN getent group "${HOST_GID}" >/dev/null || groupadd -g "${HOST_GID}" cit \
    && id -u "${HOST_UID}" >/dev/null 2>&1 || useradd -u "${HOST_UID}" -g "${HOST_GID}" -m -s /bin/bash cit

WORKDIR /app
RUN chown "${HOST_UID}:${HOST_GID}" /app

USER ${HOST_UID}:${HOST_GID}

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy

COPY --chown=${HOST_UID}:${HOST_GID} pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

COPY --chown=${HOST_UID}:${HOST_GID} . .
RUN uv sync --frozen --no-dev

ENV PORT=8001
CMD [".venv/bin/python", "-m", "apps.web_stream"]
