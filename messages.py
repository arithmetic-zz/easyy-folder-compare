"""Language for the current HTTP request, isolated between handler threads."""
from contextvars import ContextVar

language = ContextVar("language", default="de")


def tr(de, en):
    return en if language.get() == "en" else de
