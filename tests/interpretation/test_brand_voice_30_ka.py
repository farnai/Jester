import json
import re
from pathlib import Path

CORPUS_PATH = Path("backend/app/interpretation/corpus/brand_voice_30_ka.json")

STAGE_DIRECTION_PATTERNS = [
    re.compile(r"\*[^*\n]{1,100}\*"),
    re.compile(r"\((?:იცინის|ეჟვნები|იღიმის|ხრის|იცინოდა|ამოიოხრა|ოხრავს|თავს|laughs|chuckles|sighs|bows|rolls eyes|smiles|winks|grins|pauses|giggles)[^)]*\)", re.IGNORECASE),
    re.compile(r"\[(?:იცინის|ეჟვნები|იღიმის|ხრის|იცინოდა|ამოიოხრა|ოხრავს|თავს|laughs|chuckles|sighs|bows|rolls eyes|smiles|winks|grins|pauses|giggles)[^\]]*\]", re.IGNORECASE),
]

FORBIDDEN_AI_CLICHES = [
    "როგორც ხელოვნური ინტელექტი",
    "რით შემიძლია დაგეხმაროთ",
    "ბოდიშს გიხდით",
    "ჩემო ბატონო",
]

FORBIDDEN_ABUSE_OR_DIAGNOSIS = [
    "სულელი",
    "იდიოტი",
    "მახინჯი",
    "უვარგისი",
    "ნარცისი",
    "ბიპოლარული",
    "შეშლილი",
]

FORBIDDEN_LOCAL_PATH_PATTERNS = [
    "C:\\Users",
    "C:/Users",
    "file:///",
    "/Users/",
    "/home/",
]


def test_brand_voice_30_corpus_structure_and_policy():
    assert CORPUS_PATH.exists(), f"Missing corpus file: {CORPUS_PATH}"
    data = json.loads(CORPUS_PATH.read_text(encoding="utf-8"))
    texts = data["texts"]

    assert len(texts) == 30, f"Expected 30 texts, got {len(texts)}"
    expected_ids = [f"BV-{i:02d}" for i in range(1, 31)]
    assert [item["id"] for item in texts] == expected_ids

    surfaces = {item["surface"] for item in texts}
    assert surfaces == {
        "daily_energy",
        "self_insight",
        "ai_quota_gift",
        "connections_discover",
        "onboarding_empty",
        "errors_share_safety",
    }

    for item in texts:
        text = item["text"].strip()
        assert len(text) >= 20, f"{item['id']} is too short"
        assert re.search(r"[\u10A0-\u10FF]", text), f"{item['id']} must contain Georgian script"

        for pat in STAGE_DIRECTION_PATTERNS:
            assert not pat.search(text), f"{item['id']} contains stage direction: {text}"

        for cliche in FORBIDDEN_AI_CLICHES:
            assert cliche not in text, f"{item['id']} contains forbidden AI cliche: {cliche}"

        for toxic in FORBIDDEN_ABUSE_OR_DIAGNOSIS:
            assert toxic not in text, f"{item['id']} contains demeaning/diagnostic term: {toxic}"

        for path_frag in FORBIDDEN_LOCAL_PATH_PATTERNS:
            assert path_frag not in text, f"{item['id']} contains local path fragment"
