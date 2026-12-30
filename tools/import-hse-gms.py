#!/usr/bin/env python3
"""Import the HSE's public list of GPs on the GMS (medical card) scheme.

Source: https://www.sspcrs.ie/libr/html/AllGPs_GMSContract.pdf, linked from the HSE page
"GPs who accept medical cards or GP visit cards". The list names GPs who hold a medical
card contract, grouped by Local Health Office (LHO). It does not say whether a GP is taking
new patients, so OpenList shows these GPs as not yet publishing a status.

Usage: pdftotext -layout AllGPs_GMSContract.pdf gms.txt
       python3 tools/import-hse-gms.py gms.txt data/ie-gms-gps.json
"""
import json
import re
import sys

HEADER = re.compile(r"^(\d{1,2}) (\S.*?)\s*$")
NUMBER = re.compile(r"^\s+(\d{4,6})\s{2,}")
SKIP = ("Page ", "List of GPs", "(*)", "GP Number", "Process", "Publication Date", "Rho -", "at the surgery")


def parse(text):
    """Parse the pdftotext layout text.

    :param text: The layout text.
    :return: (publication date, {lho: [gp, ...]}).
    """
    published = None
    areas = {}
    lho = None
    current = None
    for line in text.split("\n"):
        stripped = line.strip()
        if not stripped:
            continue
        if stripped.startswith("Publication Date:"):
            published = stripped.split(":", 1)[1].strip()
            continue
        header = HEADER.match(line)
        if header and int(header.group(1)) <= 40 and "  " not in header.group(2):
            lho = header.group(2).strip()
            areas.setdefault(lho, [])
            current = None
            continue
        if stripped.startswith(SKIP):
            continue
        if lho and NUMBER.match(line):
            parts = re.split(r"\s{2,}", stripped)
            if len(parts) >= 3:
                registration = parts[-1] if parts[-1] in ("Online", "Paper") else ""
                address = " ".join(parts[2:-1] if registration else parts[2:])
                current = {"gp": parts[0], "name": parts[1], "address": address, "registration": registration}
                areas[lho].append(current)
            continue
        if current and len(line) - len(line.lstrip()) >= 40:
            parts = re.split(r"\s{2,}", stripped)
            if parts and parts[-1] in ("Online", "Paper") and not current["registration"]:
                current["registration"] = parts[-1]
                parts = parts[:-1]
            current["address"] = f"{current['address']} {' '.join(parts)}".strip()
    return published, areas


def title(text):
    """Title-case an upper-case name or address, keeping short words like CO and D6 readable.

    :param text: The text.
    :return: The tidied text.
    """
    text = re.sub(r"^DR\.?\s*", "Dr ", text.strip(), flags=re.I)
    words = []
    for word in text.split():
        if re.fullmatch(r"[A-Z]?\d+[A-Z]?\d*,?", word) or word == "&":
            words.append(word)
        else:
            words.append(word.capitalize() if word.isupper() else word)
    return " ".join(words).replace(" ,", ",")


def main():
    """Read, parse and write the list."""
    published, areas = parse(open(sys.argv[1], encoding="utf-8").read())
    for gps in areas.values():
        for gp in gps:
            gp["name"] = title(gp["name"])
            gp["address"] = title(gp["address"])
    data = {
        "format": "openlist-hse-gms/1",
        "source": "HSE PCRS, List of GPs on the GMS Scheme",
        "source_url": "https://www.sspcrs.ie/libr/html/AllGPs_GMSContract.pdf",
        "about_url": "https://www2.hse.ie/services/schemes-allowances/medical-cards/about-the-medical-card/gps-who-accept-medical-cards/",
        "published": published,
        "note": "GPs who hold a medical card (GMS) contract. The list does not say whether a GP is taking new patients.",
        "areas": areas,
    }
    with open(sys.argv[2], "w", encoding="utf-8") as out:
        json.dump(data, out, ensure_ascii=False, separators=(",", ":"))
    print(published, len(areas), sum(len(v) for v in areas.values()))
    for lho, gps in areas.items():
        print(f"  {lho}: {len(gps)}")


if __name__ == "__main__":
    main()
