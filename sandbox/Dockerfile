# The image every bot's Daytona v2 sandbox boots from.
# Build it with `npm run sandbox:image` (needs `daytona login`).
#
# The desktop (X display, window manager, VNC) comes from Daytona's runtime,
# not from this image; the image adds the apps the bot uses on it.
FROM debian:trixie-slim

ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    chromium \
    nodejs npm \
    python3 python3-pip python3-venv \
    git curl wget ca-certificates sudo procps jq less file \
    unzip zip xz-utils \
    xfce4-terminal xdg-utils \
    fonts-liberation fonts-noto-color-emoji \
  && rm -rf /var/lib/apt/lists/*

# A regular user with password-free sudo: Chromium refuses to run as root
# without turning off its own sandbox.
RUN useradd --create-home --shell /bin/bash daytona \
  && echo 'daytona ALL=(ALL) NOPASSWD:ALL' > /etc/sudoers.d/daytona \
  && chmod 0440 /etc/sudoers.d/daytona

USER daytona
WORKDIR /home/daytona
ENV HOME=/home/daytona
