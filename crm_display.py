"""Serialize stored UTC timestamps and name local workflow simulations."""
from datetime import datetime, timezone

SIMULATION_TITLES = {
    "Contact Synced": "Contact record simulated",
    "Activity Logged": "Activity log simulated",
    "Deal Stage Updated": "Deal stage simulated",
    "Task Created": "Follow-up task simulated",
}


def utc_iso(value: datetime) -> str:
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def simulation_title(title: str) -> str:
    label = title.removeprefix("Simulated CRM workflow: ")
    return SIMULATION_TITLES.get(label, title)
