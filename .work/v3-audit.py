"""Check delivered assets, original subjects, screenshots and browser cleanup."""
import email
import json
import re
from email import policy
from email.utils import getaddresses
from pathlib import Path

release = Path('交付/campus-event-planner')
raw = Path('参考资料/真实素材_原件')
assets = release / 'assets/mail'
expected = {'mail1_image002.jpg', 'mail1_image004.jpg', 'mail2_image001.png'}
assert {p.name for p in assets.iterdir()} == expected
assert all((assets / name).read_bytes() == (Path('.work/素材解析') / name).read_bytes() for name in expected)
assert not any(p.suffix.lower() in {'.eml', '.mp4'} for p in release.rglob('*'))
recipients, subjects = set(), set()
for path in raw.glob('*.eml'):
    msg = email.message_from_bytes(path.read_bytes(), policy=policy.default)
    subjects.add(str(msg['Subject']))
    for label in ('To', 'Cc', 'Bcc', 'Delivered\x2dTo', 'X-Original-To', 'Envelope-To'):
        recipients.update(addr.lower() for _, addr in getaddresses(msg.get_all(label, [])) if '@' in addr)
assert len(subjects) == 3 and recipients
data = (release / 'js/data.js').read_text(encoding='utf-8')
recorded = {json.loads(v) for v in re.findall(r'subject:("(?:[^"\\]|\\.)*")', data)}
if recorded != subjects:
    for subject in sorted(subjects):
        print(json.dumps(subject, ensure_ascii=False))
assert recorded == subjects
texts = [p.read_text(encoding='utf-8') for p in release.rglob('*') if p.suffix in {'.js', '.html', '.md', '.css'}]
assert not any('\ufffd' in text or any(addr in text.lower() for addr in recipients) for text in texts)
assert not list(Path('.work').glob('edge-test-*'))
assert len(list(Path('archive/2026-11-24_v2截图').glob('v2-*.png'))) == 6
screens = sorted(Path('.work/screenshots').glob('v3-*.png'))
assert len(screens) == 8
for p in screens:
    data = p.read_bytes()
    width, height = [int.from_bytes(data[i:i+4], 'big') for i in (16,20)]
    assert (width, height) == ((390, 844) if 'mobile' in p.name else (1440, 940))
    print(p.name, width, height)
print('Verified three exact subjects, three allowlisted assets, no raw mail, recipients or replacement characters, and no Edge test profiles.')
