from __future__ import annotations

from typing import Any, Dict

project_config: Dict[str, Any] = {}


def set_project_config(config: Dict[str, Any]) -> None:
    global project_config
    project_config = dict(config)


def get_project_config() -> Dict[str, Any]:
    return dict(project_config)
