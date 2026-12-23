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
STUDENT = ROOT / "261216　最新/受講者用"
TEACHER = ROOT / "261216　最新/講師用"
PROJECT_ROOTS = {"src", ".mvn", "mvnw", "mvnw.cmd", "pom.xml", "はじめにお読みください.txt"}
STARTER_ROOTS = {"src", ".mvn", ".gitignore", "mvnw.cmd", "pom.xml", "DBSET"}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def sync_file(source, target):
    if not source.is_file():
        raise FileNotFoundError(f"配布元が見つかりません: {source}")
    if target.is_file() and target.read_bytes() == source.read_bytes():
        return
    if args.check:
        raise ValueError(f"配布先が正本と一致しません: {target}")
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source, target)
    assert target.read_bytes() == source.read_bytes(), target


def members(source, prefix, roots=None):
    if not source.is_dir():
        raise FileNotFoundError(f"配布元フォルダーが見つかりません: {source}")
    files = {}
    for path in sorted(source.rglob("*")):
        relative = path.relative_to(source)
        if not path.is_file() or any(part in EXCLUDED for part in relative.parts):
            continue
        if "test_bk" in relative.parts or path.suffix in {".zip", ".class", ".jar", ".log"}:
            continue
        if path.name.startswith("~$"):
            continue
        if roots is not None and relative.parts[0] not in roots:
            continue
        files[(Path(prefix) / relative).as_posix()] = path
    if not files:
        raise ValueError(f"配布元が空です: {source}")
    return files


def matches_source(package, files):
    with zipfile.ZipFile(package) as output:
        if sorted(output.namelist()) != sorted(files):
            return False
        for member, path in files.items():
            actual, expected = output.read(member), path.read_bytes()
            if actual == expected:
                continue
            # Gitのチェックアウトで変わるテキストの改行コードだけを許容する。
            if b"\0" in expected or actual.replace(b"\r\n", b"\n") != expected.replace(b"\r\n", b"\n"):
                return False
    return True


def archive(destination, files, teacher_folder=None):
    destination = ROOT / destination
    if not destination.is_file() or not matches_source(destination, files):
        if args.check:
            raise ValueError(f"ZIPの内容が配布元と異なります: {destination}")
        data = BytesIO()
        with zipfile.ZipFile(data, "w", zipfile.ZIP_DEFLATED) as output:
            for member, path in files.items():
                output.write(path, member)
        if not matches_source(data, files):
            raise ValueError(f"作成したZIPの照合に失敗しました: {destination}")
        destination.write_bytes(data.getvalue())
    if teacher_folder:
        sync_file(destination, TEACHER / teacher_folder / destination.name)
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
mode = parser.add_mutually_exclusive_group()
mode.add_argument("--check", action="store_true", help="配布元とPDF・ZIP・照合結果を照合する（書き込みなし）")
mode.add_argument("--pdf-only", action="store_true", help="共通・追加のPDFだけを各配布先と受講者用ZIPに同期する")
args = parser.parse_args()
guides = [
    ("output/pdf/EIMS_Comprehensive_Exercise_Guide.pdf", "アプリ総合演習ガイド(共通機能).pdf", "01_共通機能"),
    ("追加機能の設計書/output/EIMS_追加機能設計書.pdf", "アプリ総合演習ガイド(追加機能設計書).pdf", "02_追加機能"),
]
for source, name, folder in guides:
    for target in (ROOT / Path(source).name, ROOT / "EIMS_受講者配布資料" / name,
                   STUDENT / "演習資料" / name, TEACHER / folder / name):
        sync_file(ROOT / source, target)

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
    target = STUDENT / "DBSET" / relative
    if not target.exists() or source.read_bytes().replace(b"\r\n", b"\n") != target.read_bytes().replace(b"\r\n", b"\n"):
        sync_file(source, target)

# 受講者一式には指定した教材だけを収録し、作業用コピーや講師用資料を混ぜない。
starter = members(STUDENT, "EIMS_StarterKits/EIMS_SpringBoot", STARTER_ROOTS)
materials = STUDENT / "演習資料"
templates = members(materials / "テスト関連のテンプレート", "テスト関連のテンプレート")
student_files = {**starter, **templates, "予実管理表.xlsx": materials / "予実管理表.xlsx"}
student_files.update({name: materials / name for _, name, _ in guides})
archives = [
    archive("EIMS_SpringBoot_Basic(解答).zip", members(ROOT / "EIMS_SpringBoot_Basic", "EIMS_SpringBoot_Basic", PROJECT_ROOTS), "01_共通機能"),
    archive("EIMS_SpringBoot_Additional(追加機能解答).zip", members(ROOT / "EIMS_SpringBoot_Additional", "EIMS_SpringBoot_Additional", PROJECT_ROOTS), "02_追加機能"),
    archive("EIMS_TestCode(解答).zip", members(ROOT / "EIMS_TestCode", "EIMS_TestCode"), "03_DB・テストコード"),
    archive("DBSET.zip", members(ROOT / "DBSET", "DBSET"), "03_DB・テストコード"),
    archive("EIMS_StarterKits.zip", starter),
    archive("テスト関連のテンプレート.zip", templates),
    archive(STUDENT_ZIP, student_files),
]
pdfs = [Path(source).name for source, _, _ in guides]
manifest = {"pdfs": [{"path": name, "sha256": digest((ROOT / name).read_bytes())} for name in pdfs],
            "archives": archives}
if args.check:
    if manifest != json.loads(REPORT.read_text(encoding="utf-8")):
        raise ValueError("現行の配布物と配布物照合結果.jsonが一致しません。")
else:
    REPORT.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
for item in archives:
    print(f"{item['path']}: {item['files']}ファイルを照合済み")
