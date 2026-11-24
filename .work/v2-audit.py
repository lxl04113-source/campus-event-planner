"""Verify offline release assets without printing private addresses."""
import email
import re
from email import policy
from email.utils import getaddresses
from pathlib import Path

release = Path('交付/campus-event-planner')
archive = Path('archive/2026-11-24_v1基础测试版')
raw = Path('参考资料/真实素材_原件')
extracted = Path('.work/素材解析')
assets = release / 'assets/mail'
expected = {'mail1_image002.jpg', 'mail1_image004.jpg', 'mail2_image001.png'}
assert {f.name for f in assets.iterdir()} == expected
assert all((assets / name).read_bytes() == (extracted / name).read_bytes() for name in expected)
assert not any(f.suffix.lower() in {'.eml', '.mp4'} for f in release.rglob('*'))
assert sum(f.is_file() for f in archive.rglob('*')) == 19
assert (archive / 'js/data.js').read_bytes() == (release / 'tests/fixtures/synthetic-mail.js').read_bytes()

recipients = set()
for source in raw.glob('*.eml'):
    message = email.message_from_bytes(source.read_bytes(), policy=policy.default)
    for label in ('To','Cc','Bcc','Delivered\x2dTo','X-Original-To','Envelope-To'):
        recipients.update(addr.lower() for _, addr in getaddresses(message.get_all(label, [])) if '@' in addr)
assert recipients
texts = [f.read_text(encoding='utf-8') for f in release.rglob('*') if f.suffix in {'.js','.html','.md','.css'}]
assert not any('\ufffd' in body for body in texts)
rendered = (release / 'js/mail-bodies.js').read_text(encoding='utf-8')
assert not re.search(r'From-domain:|Delivered[-]To:|Authentication-Results:|Attachments:|\[cid:|^Subject:|^Date:',rendered,re.M)
assert not any(addr in body.lower() for addr in recipients for body in texts)
assert not list(Path('.work').glob('edge-test-*'))
print('Privacy: 3 allowlisted assets verified by byte equality; no raw mails, private recipients, mail 3 poster or replacement characters.')
print('Archive: 19 files; fixture byte-identical to original v1 data. No temporary Edge profile remains.')
screens = sorted(Path('.work/screenshots').glob('v2-*.png'))
assert len(screens) == 6
for f in screens:
    w = int.from_bytes(f.read_bytes()[16:20], 'big')
    h = int.from_bytes(f.read_bytes()[20:24], 'big')
    assert (w, h) == ((390, 844) if 'mobile' in f.name else (1440, 940))
    print(f.name, w, h)

