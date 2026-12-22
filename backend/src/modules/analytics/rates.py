from datetime import date
from decimal import Decimal
from threading import Lock
from time import monotonic
from urllib.parse import urlencode
from urllib.request import urlopen

from defusedxml.ElementTree import fromstring
from pydantic import BaseModel

from src.common_types import JsonDecimal

_RATES_URL = "https://www.cbr.ru/scripts/XML_daily.asp"
_LOCK = Lock()


class ExchangeRates(BaseModel):
    date: date
    USD: JsonDecimal
    EUR: JsonDecimal


_cached: tuple[date, float, ExchangeRates] | None = None


def get_exchange_rates(day: date) -> ExchangeRates:
    global _cached
    with _LOCK:
        if _cached and _cached[0] == day and monotonic() - _cached[1] < 3600:
            return _cached[2]
        query = urlencode({"date_req": day.strftime("%d/%m/%Y")})
        with urlopen(f"{_RATES_URL}?{query}", timeout=3) as response:
            payload = response.read(65537)
        if len(payload) > 65536:
            raise ValueError("Слишком большой ответ источника курсов")
        root = fromstring(payload)
        rates = {}
        for currency in root.findall("Valute"):
            code = currency.findtext("CharCode")
            if code not in {"USD", "EUR"}:
                continue
            nominal = Decimal(currency.findtext("Nominal", "0"))
            value = Decimal(currency.findtext("Value", "0").replace(",", "."))
            if not nominal.is_finite() or not value.is_finite() or nominal <= 0 or value <= 0:
                raise ValueError("Некорректный курс валюты")
            rates[code] = value / nominal
        if set(rates) != {"USD", "EUR"}:
            raise ValueError("Курс валюты отсутствует")
        day_text, month, year = root.attrib["Date"].split(".")
        effective = date(int(year), int(month), int(day_text))
        result = ExchangeRates(date=effective, USD=rates["USD"], EUR=rates["EUR"])
        _cached = day, monotonic(), result
        return result
