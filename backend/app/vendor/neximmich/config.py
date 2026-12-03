"""What an app tells the module at its start: its name, what it takes from Immich and in which form.

``accepts`` (decision 8): ``image``, ``video`` or both; the dialog offers only those, a video for an app of photos is
refused. ``forms`` (decision 7): the forms the dialog offers, the first chosen at the start:

- ``original``: the file as it lies in Immich (nexnotes, nexlore, nextasks; the app makes its own view of it);
- ``preview``: the large picture Immich made of it (nexfolk, which makes 512 px of it anyway);
- ``mail``: the large picture as JPEG, for a mail ("Für Mail (JPEG, verkleinert)"), with ``original`` as the second
  choice (nexmail: ``forms=("mail", "original")``).

``people`` (decision 10): the tab "Personen" with the named people of Immich and their faces (nexfolk). It shows only
where the person's key may read people and faces (``person.read``, ``face.read``).

``preview_over_limit`` (since 0.1.3, only where the app switches it on; nexdiary): a photo whose original is larger
than the app's limit is not greyed out in the dialog but taken as the large picture Immich made of it (``preview``),
and the dialog says so on its tile. For an app that draws every photo smaller anyway (nexdiary: 2560 px), where the
limit is only what it reads in. Videos over the limit stay refused. Off, nothing changes against 0.1.2."""

from __future__ import annotations

from dataclasses import dataclass

KINDS = ("image", "video")
FORMS = ("original", "preview", "mail")


@dataclass(frozen=True)
class AppConfig:
    app_name: str
    accepts: tuple[str, ...] = ("image", "video")
    forms: tuple[str, ...] = ("original",)
    people: bool = False
    #: Since 0.1.3: a photo larger than the limit comes as Immich's large picture instead of being refused.
    preview_over_limit: bool = False
    #: The logger the module writes to; default ``<app>.immich``.
    logger_name: str = ""

    def __post_init__(self) -> None:
        if not self.accepts or any(kind not in KINDS for kind in self.accepts):
            raise ValueError(f"accepts: one or both of {KINDS}")
        if not self.forms or any(form not in FORMS for form in self.forms) or len(set(self.forms)) != len(self.forms):
            raise ValueError(f"forms: one or more of {FORMS}, each once")
        if "mail" in self.forms and "video" in self.accepts:
            raise ValueError("the form mail is for photos only")
        if self.preview_over_limit and ("original" not in self.forms or "image" not in self.accepts):
            raise ValueError("preview_over_limit is for photos taken as the original")

    @property
    def logger(self) -> str:
        return self.logger_name or f"{self.app_name}.immich"


_current: AppConfig | None = None


def configure(config: AppConfig) -> None:
    global _current
    _current = config


def current() -> AppConfig:
    if _current is None:
        raise RuntimeError("neximmich is not configured: call neximmich.configure(AppConfig(...)) at the start")
    return _current
