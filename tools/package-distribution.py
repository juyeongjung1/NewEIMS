"""更新済みPDFとソースを配布先へ同期し、ZIP内の全ファイルを照合する。"""
from argparse import ArgumentParser
from copy import copy
from io import BytesIO
from pathlib import Path
import hashlib
import json
import shutil
import zipfile

ROOT = Path(__file__).resolve().parents[1]
EXCLUDED = {"target", "node_modules", ".git", ".settings", "__pycache__", "old"}
STUDENT_ZIP = "EIMS_受講者配布資料/EIMS_受講者配布資料.zip"
REPORT = ROOT / "docs/配布物照合結果.json"


def digest(data):
    return hashlib.sha256(data).hexdigest()


def copy_pdf(source, destinations):
    source = ROOT / source
    if not source.is_file():
        raise FileNotFoundError(f"PDFを先に生成してください: {source}")
    for destination in destinations:
        target = ROOT / destination
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, target)
        assert digest(target.read_bytes()) == digest(source.read_bytes())


def archive(source, destination, prefix, project=False):
    source, destination = ROOT / source, ROOT / destination
    project_roots = {"src", ".mvn", "mvnw", "mvnw.cmd", "pom.xml", "はじめにお読みください.txt"}
    files = []
    for path in sorted(source.rglob("*")):
        relative = path.relative_to(source)
        if not path.is_file() or any(part in EXCLUDED for part in relative.parts):
            continue
        if "test_bk" in relative.parts or path.suffix in {".zip", ".class", ".jar", ".log"}:
            continue
        if path.name.startswith("~$"):
            continue
        if project and relative.parts[0] not in project_roots:
            continue
        files.append((path, str(Path(prefix) / relative).replace("\\", "/")))
    with zipfile.ZipFile(destination, "w", zipfile.ZIP_DEFLATED) as output:
        for path, member in files:
            output.write(path, member)
    with zipfile.ZipFile(destination) as output:
        assert output.testzip() is None
        assert len(output.infolist()) == len(files)
        for path, member in files:
            assert output.read(member) == path.read_bytes(), member
    return {"path": str(destination.relative_to(ROOT)).replace("\\", "/"),
            "files": len(files), "sha256": digest(destination.read_bytes())}


def update_pdf_archive(path, guides):
    """既存の受講者用ZIPでガイドのみを差し替え、ほかの教材も元の内容と照合する。"""
    data = BytesIO()
    with zipfile.ZipFile(path) as source:
        if not guides.keys() <= set(source.namelist()):
            raise ValueError(f"受講者用ZIPに必要なガイドがありません: {path}")
        with zipfile.ZipFile(data, "w") as output:
            output.comment = source.comment
            for item in source.infolist():
                name = item.filename
                if name in guides:
                    output.write(guides[name], name, compress_type=item.compress_type)
                else:
                    output.writestr(copy(item), source.read(item))
        with zipfile.ZipFile(data) as updated:
            assert updated.namelist() == source.namelist()
            for name in updated.namelist():
                expected = guides[name].read_bytes() if name in guides else source.read(name)
                assert updated.read(name) == expected, name
    path.write_bytes(data.getvalue())


parser = ArgumentParser(description=__doc__)
parser.add_argument("--pdf-only", action="store_true", help="共通・追加のPDFだけを各配布先と受講者用ZIPに同期する")
args = parser.parse_args()
guides = [
    ("output/pdf/EIMS_Comprehensive_Exercise_Guide.pdf", "アプリ総合演習ガイド(共通機能).pdf", "01_共通機能"),
    ("追加機能の設計書/output/EIMS_追加機能設計書.pdf", "アプリ総合演習ガイド(追加機能設計書).pdf", "02_追加機能"),
]
for source, name, folder in guides:
    copy_pdf(source, [
        Path(source).name,
        f"EIMS_受講者配布資料/{name}",
        f"261216　最新/受講者用/演習資料/{name}",
        f"261216　最新/講師用/{folder}/{name}",
    ])

if args.pdf_only:
    manifest = json.loads(REPORT.read_text(encoding="utf-8"))
    package = next(item for item in manifest["archives"] if item["path"] == STUDENT_ZIP)
    update_pdf_archive(ROOT / STUDENT_ZIP, {name: ROOT / source for source, name, _ in guides})
    for item in [*manifest["pdfs"], package]:
        item["sha256"] = digest((ROOT / item["path"]).read_bytes())
    REPORT.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("共通・追加のPDFを各配布先に同期し、受講者用ZIPの全ファイルを照合しました。")
    raise SystemExit

# ルートのDBSETを正本とし、スターターの同種SQL・バッチを配布前に同期する。
# スターターだけにある任意課題用のページングSQLは、そのまま残す。
for source in (ROOT / "DBSET").rglob("*"):
    relative = source.relative_to(ROOT / "DBSET")
    if not source.is_file() or "old" in relative.parts or source.suffix == ".zip":
        continue
    target = ROOT / "EIMS_受講者配布資料/EIMS_StarterKits/EIMS_SpringBoot/DBSET" / relative
    target.parent.mkdir(parents=True, exist_ok=True)
    if not target.is_file() or target.read_bytes() != source.read_bytes():
        shutil.copyfile(source, target)

archives = [
    archive("EIMS_SpringBoot_Basic", "EIMS_SpringBoot_Basic(解答).zip", "EIMS_SpringBoot_Basic", True),
    archive("EIMS_SpringBoot_Additional", "EIMS_SpringBoot_Additional(追加機能解答).zip", "EIMS_SpringBoot_Additional", True),
    archive("EIMS_TestCode", "EIMS_TestCode(解答).zip", "EIMS_TestCode"),
    archive("DBSET", "DBSET.zip", "DBSET"),
    archive("EIMS_受講者配布資料/EIMS_StarterKits", "EIMS_StarterKits.zip", "EIMS_StarterKits"),
    archive("EIMS_受講者配布資料/テスト関連のテンプレート", "テスト関連のテンプレート.zip", "テスト関連のテンプレート"),
    archive("EIMS_受講者配布資料", STUDENT_ZIP, ""),
]
pdfs = [Path(source).name for source, _, _ in guides]
manifest = {"pdfs": [{"path": name, "sha256": digest((ROOT / name).read_bytes())} for name in pdfs],
            "archives": archives}
REPORT.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
for item in archives:
    print(f"{item['path']}: {item['files']}ファイルを照合済み")
