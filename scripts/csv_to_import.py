#!/usr/bin/env python3
"""Перетворює CSV з оголошеннями з Telegram на:
  - src/data/imported.json          (дані для демо-режиму сайту)
  - supabase/import-telegram.sql    (вставка в базу Supabase)

Запуск:  python3 scripts/csv_to_import.py шлях/до/файлу.csv
"""
import csv, json, re, sys, uuid, secrets, hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CHANNEL = "ukr_in_london"
NS = uuid.UUID("6c1b6c5e-2b7a-4d0e-9a51-7f3f0d2a8c11")


def phone(v):
    v = re.sub(r"[^\d+]", "", v or "")
    if not v:
        return None
    if v.startswith("07"):
        v = "+44" + v[1:]
    elif v.startswith("447"):
        v = "+" + v
    return v


def telegram(v):
    v = (v or "").strip()
    if not v:
        return None
    if re.fullmatch(r"\+?\d{10,15}", v.replace(" ", "")):
        return phone(v)
    return "@" + v.lstrip("@").replace("https://t.me/", "")


def est(price, period):
    if not price:
        return None, None, None
    p = int(float(price))
    if period == "week":
        return p, int(round(p * 52 / 12 / 10) * 10), "month"
    return int(round(p * 12 / 52 / 5) * 5), p, "week"


def district(pc):
    pc = (pc or "").strip().upper()
    return pc.split(" ")[0] if pc else None


def convert(path):
    rows = list(csv.DictReader(open(path, encoding="utf-8-sig")))
    out = []
    for r in rows:
        w, m, estimated = est(r["price"], r["price_period"])
        pc = r["postcode"].strip().upper() or None
        approx = r["postcode_is_approx"] == "yes" or not r["address"].strip()
        out.append({
            "id": str(uuid.uuid5(NS, f"{CHANNEL}/{r['source_message_id']}")),
            "created_at": r["posted_date"] + "T12:00:00Z",
            "type": r["listing_type"],
            "room_size": r["room_size"] or None,
            "title": r["title"].strip(),
            "description": r["description"].strip() or None,
            "address": None if approx else r["address"].strip(),
            "postcode": None if approx else pc,
            "postcode_district": district(pc),
            "geocode_postcode": district(pc) if approx else pc,
            "area": r["area"].strip() or None,
            "lat": None, "lng": None,
            "location_approx": approx,
            "available_from": r["available_from"],
            "available_to": r["available_to"],
            "dates_assumed": r["dates_assumed"] == "yes",
            "price_week": w, "price_month": m,
            "price_estimated": estimated,
            "deposit": (("£" + r["deposit"]) if r["deposit"].strip().isdigit() else r["deposit"].strip()) or None,
            "bills_included": True if r["bills_included"] == "yes" else None,
            "contact_name": r["contact_name"].strip() or None,
            "phone": phone(r["phone"]),
            "whatsapp": phone(r["whatsapp"]),
            "telegram": telegram(r["telegram"]),
            "contact_via_post": r["contact_via_post_only"] == "yes",
            "media": [],
            "photos_in_post": int(r["photos_in_post"] or 0),
            "source": "telegram",
            "source_channel": CHANNEL,
            "source_url": r["source_post_url"],
            "source_message_id": r["source_message_id"],
            "source_posted_at": r["posted_date"],
            "needs_review": r["needs_review"] or None,
        })
    return out


def sql_val(v):
    if v is None:
        return "null"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int, float)):
        return str(v)
    if isinstance(v, (list, dict)):
        v = json.dumps(v, ensure_ascii=False)
    return "'" + str(v).replace("'", "''") + "'"


COLS = ["id", "type", "room_size", "title", "description", "address", "postcode",
        "postcode_district", "geocode_postcode", "area", "location_approx", "available_from",
        "available_to", "dates_assumed", "price_week", "price_month", "price_estimated",
        "deposit", "bills_included", "contact_name", "phone", "whatsapp", "telegram",
        "contact_via_post", "media", "photos_in_post", "source", "source_channel",
        "source_url", "source_message_id", "source_posted_at", "needs_review"]


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else str(ROOT / "data" / "telegram.csv")
    items = convert(src)
    demo = [{k: v for k, v in i.items() if k != "needs_review"} for i in items]
    (ROOT / "src" / "data" / "imported.json").write_text(
        json.dumps(demo, ensure_ascii=False, indent=1), encoding="utf-8")
    lines = ["-- Імпорт оголошень з Telegram (згенеровано scripts/csv_to_import.py)",
             "-- Повторний запуск безпечний: дублікати пропускаються.", ""]
    for i in items:
        token_hash = hashlib.sha256(secrets.token_hex(24).encode()).hexdigest()
        vals = ", ".join(sql_val(i[c]) for c in COLS)
        lines.append(
            f"insert into public.listings ({', '.join(COLS)}, manage_token_hash)\n"
            f"values ({vals}, '{token_hash}')\n"
            f"on conflict (source_channel, source_message_id) do nothing;")
    (ROOT / "supabase" / "import-telegram.sql").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"Готово: {len(items)} оголошень")


if __name__ == "__main__":
    main()
