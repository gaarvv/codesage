"""Keeps the AI from being used up: a limit for each visitor, and a check for bots."""
import ipaddress
import logging
import math
import os
import time
from collections import OrderedDict, deque
from threading import Lock

import httpx
from fastapi import Header, HTTPException, Request

logger = logging.getLogger(__name__)

# How many questions in how many seconds. Everyone behind one address, such as a
# school, shares these.
LIMITS = ((5, 60), (50, 24 * 60 * 60))
MOST_VISITORS = 10_000  # Remembered at once. Beyond that, the quietest are forgotten.


class Limiter:
    """Counts in memory, so a restart starts again from zero, and each server counts alone."""

    def __init__(self, limits=LIMITS, clock=time.monotonic):
        self._limits = limits
        self._clock = clock
        self._most = max(count for count, _ in limits)
        self._longest = max(seconds for _, seconds in limits)
        self._asked = OrderedDict()  # Visitor -> when they asked, the quietest visitor first.
        self._lock = Lock()

    def ask(self, visitor: str) -> int:
        """Counts a question. Returns 0, or how many seconds this visitor has to wait."""
        now = self._clock()
        with self._lock:
            times = self._asked.setdefault(visitor, deque(maxlen=self._most))
            wait = max((times[-count] + seconds - now for count, seconds in self._limits if len(times) >= count), default=0)
            if wait > 0:
                return math.ceil(wait)
            times.append(now)
            self._asked.move_to_end(visitor)
            while len(self._asked) > MOST_VISITORS or next(iter(self._asked.values()))[-1] <= now - self._longest:
                self._asked.popitem(last=False)
            return 0


limiter = Limiter()


def visitor(request: Request) -> str:
    """The visitor's address. Render's servers sit behind Cloudflare, which sets this header
    and refuses requests that bring their own. X-Forwarded-For can be faked, so it isn't used."""
    address = request.headers.get("cf-connecting-ip")
    if not address:
        if "RENDER" in os.environ:
            logger.warning("No CF-Connecting-IP header, so all visitors share one limit")
        address = request.client.host if request.client else ""
    try:
        ip = ipaddress.ip_address(address)
    except ValueError:
        return address
    # One home gets a whole /64 of IPv6 addresses, and could use a new one for every question.
    return str(ipaddress.ip_network((ip, 64), strict=False)) if ip.version == 6 else str(ip)


def is_person(token: str) -> bool:
    """Asks Cloudflare Turnstile about the token that the site got for this visitor.
    Without TURNSTILE_SECRET_KEY there's no check, only the limit."""
    secret = os.environ.get("TURNSTILE_SECRET_KEY")
    if not secret:
        return True
    if not token or len(token) > 2048:
        return False
    try:
        answer = httpx.post(
            "https://challenges.cloudflare.com/turnstile/v0/siteverify",
            data={"secret": secret, "response": token},
            timeout=10,
        ).json()
    except (httpx.HTTPError, ValueError) as error:
        answer = {"error-codes": ["internal-error"]}
        logger.warning("Cloudflare didn't answer: %s", type(error).__name__)
    if answer.get("success"):
        return True
    codes = answer.get("error-codes", [])
    if "internal-error" in codes:
        # Cloudflare's trouble shouldn't cost learners their tutor. The limit still holds.
        logger.warning("Let a visitor in without the bot check")
        return True
    if any("secret" in code for code in codes):
        logger.error("Cloudflare doesn't accept TURNSTILE_SECRET_KEY, so nobody can ask Sage")
    return False


# Plain `def`, so FastAPI runs it in its thread pool: asking Cloudflare blocks.
def protect(request: Request, x_turnstile_token: str = Header("")) -> None:
    wait = limiter.ask(visitor(request))
    if wait:
        raise HTTPException(429, "Too many questions. Try again later.", {"Retry-After": str(wait)})
    if not is_person(x_turnstile_token):
        raise HTTPException(403, "The bot check failed.")
