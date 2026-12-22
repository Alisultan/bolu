"""Exchange rates and money conversion.

Expenses keep the currency they were paid in. Balances are worked out in US
dollars at today's rates and then shown to each person in the currency they
picked, so nobody has to juggle euros, dollars and tenge at once.

Rates come from https://open.er-api.com (ExchangeRate-API's free feed, updated
daily, no key needed). They're cached in memory and in the database, so the app
keeps working if the feed is briefly unreachable.
"""

import json
import logging
import time
import urllib.request
from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Integer, JSON, String
from sqlalchemy.orm import Session

from backend.database import Base

logger = logging.getLogger("bolu.currency")

RATES_URL = "https://open.er-api.com/v6/latest/USD"
REFRESH_SECONDS = 6 * 60 * 60

# Offered in the app, most useful first. Any code the feed knows is accepted.
SUPPORTED_CURRENCIES = [
    "KZT", "USD", "EUR", "RUB", "KGS", "UZS", "TRY", "GBP", "CNY", "AED",
    "GEL", "AMD", "AZN", "TJS", "BYN", "UAH", "PLN", "CZK", "CHF", "JPY",
    "KRW", "THB", "INR", "CAD", "AUD", "SGD", "HKD", "SEK", "NOK", "DKK",
    "HUF", "ILS", "EGP", "SAR", "QAR", "MYR", "IDR", "VND", "MNT", "BRL",
]

# Used only if the feed has never been reachable (e.g. first start offline).
FALLBACK_RATES = {
    "USD": 1.0, "KZT": 455.0, "EUR": 0.92, "RUB": 83.0, "KGS": 87.4, "UZS": 12000.0,
    "TRY": 50.9, "GBP": 0.77, "CNY": 7.2, "AED": 3.67,
}


class ExchangeRates(Base):
    __tablename__ = "exchange_rates"

    id = Column(Integer, primary_key=True)
    base = Column(String, nullable=False, default="USD")
    rates = Column(JSON, nullable=False)
    updated_at = Column(DateTime(timezone=True), nullable=False)


_cache: dict = {"rates": None, "updated_at": None, "checked": 0.0}


def _fetch_rates():
    request = urllib.request.Request(RATES_URL, headers={"User-Agent": "bolu-app"})
    with urllib.request.urlopen(request, timeout=8) as response:
        data = json.loads(response.read())

    if data.get("result") != "success" or "rates" not in data:
        raise ValueError("Unexpected exchange rate response")

    updated = datetime.fromtimestamp(data.get("time_last_update_unix", time.time()), timezone.utc)
    return {code: float(rate) for code, rate in data["rates"].items()}, updated


def get_rates(db: Session) -> tuple[dict[str, float], datetime | None]:
    """Units of each currency per 1 USD, and when the feed last updated them."""
    now = time.time()

    if _cache["rates"] and now - _cache["checked"] < REFRESH_SECONDS:
        return _cache["rates"], _cache["updated_at"]

    stored = db.query(ExchangeRates).order_by(ExchangeRates.id.desc()).first()

    try:
        rates, updated = _fetch_rates()

        if stored is None:
            stored = ExchangeRates(base="USD", rates=rates, updated_at=updated)
            db.add(stored)
        else:
            stored.rates = rates
            stored.updated_at = updated
        db.commit()
    except Exception as error:  # network trouble: fall back to what we have
        logger.warning("Could not refresh exchange rates: %s", error)
        db.rollback()

        if stored is not None:
            rates, updated = stored.rates, stored.updated_at
        elif _cache["rates"]:
            rates, updated = _cache["rates"], _cache["updated_at"]
        else:
            rates, updated = FALLBACK_RATES, None

    _cache.update(rates=rates, updated_at=updated, checked=now)
    return rates, updated


def normalize_currency(code: str | None, rates: dict[str, float], default: str = "KZT") -> str:
    code = (code or "").strip().upper()
    return code if code in rates else default


def convert(amount: float, from_code: str, to_code: str, rates: dict[str, float]) -> float:
    if from_code == to_code:
        return amount
    from_rate = rates.get(from_code) or 1.0
    to_rate = rates.get(to_code) or 1.0
    return amount / from_rate * to_rate
