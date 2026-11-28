"""Generate and audit the three offline mail copies using Python's standard library."""
import argparse
import hashlib
import re
from datetime import timedelta, timezone
from email import policy
from email.parser import BytesParser
from html import escape, unescape
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

PROJECT = Path(__file__).resolve().parent.parent
SOURCE = PROJECT / '参考资料' / '真实素材_原件'
DELIVERY = PROJECT / '交付' / 'campus-event-planner'
HK = timezone(timedelta(hours=8))
MAILS = {
    'cantonese': ('11月2日', '語文教育中心（ASLLC）', {
        'image002.jpg': ('mail1_image002.jpg', '粵語加油站场次时间表'),
        'image004.jpg': ('mail1_image004.jpg', '粵語加油站每周主题'),
    }),
    'coach': ('[Briefing Session]', 'Career Development Services, Student Affairs Office', {
        'image001.png': ('mail2_image001.png', '共融教練計劃海报及申请二维码'),
        'image002.png': ('mail2_image002.png', '香港教育大學'),
        'image003.png': ('mail2_image003.png', 'Student Affairs Office'),
    }),
    'band': ('【誠邀出席】', '香港教育大學管樂團', {'image001.png': None}),
}
EMAIL = re.compile(r"[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9.-]+\.[A-Z]{2,}", re.I)
RECIPIENT_HEADERS = (
    'To', 'Cc', 'Bcc', 'Delivered\x2dTo', 'Envelope-To', 'X-Envelope-To', 'X-Original-To',
    'Resent-To', 'Resent-Cc', 'Resent-Bcc', 'Apparently-To', 'X-MS-Exchange-Organization-OriginalEnvelopeRecipients',
)
ALLOWED_TAGS = set('a b blockquote br div em font h1 h2 h3 h4 hr i li ol o:p p pre span strong sub sup '
                   'table tbody td th thead tfoot tr u ul'.split())
VOID_TAGS = {'br', 'hr', 'img'}
BLOCKED_TAGS = {'script', 'iframe', 'object', 'template', 'svg', 'math', 'form', 'audio', 'video', 'noscript'}
ATTRS = set('id class lang dir title style align valign width height rowspan colspan border cellpadding '
            'cellspacing bgcolor link vlink color face size type start name alt'.split())
UNSAFE_CSS = re.compile(r'@import\b|(?:url|image-set|expression)\s*\(|-moz-binding|behavior\s*:', re.I)
CSP = "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"


def contains_recipient(value, recipients):
    decoded = unquote(unescape(value)).casefold()
    return any(address in decoded for address in recipients)


def check_rendered_mail(html, name, recipients):
    visible = re.sub(r'<[^>]*>', '', html)
    if (contains_recipient(html, recipients) or contains_recipient(visible, recipients) or
            re.search(r'Delivered[-]To|\bcid:|\ufffd', html, re.I)):
        raise ValueError(f'{name} 副本含未清理资料或解码错误')


class CopyBody(HTMLParser):
    def __init__(self, attachments, recipients):
        super().__init__(convert_charrefs=False)
        self.attachments = attachments
        self.recipients = recipients
        self.styles = []
        self.body = []
        self.body_attrs = ''
        self.images = set()
        self.omitted = 0
        self.in_body = False
        self.in_style = False
        self.blocked = []
        self.text = []

    def css(self, value):
        content = re.sub(r'/\*.*?\*/', '', value, flags=re.S)
        return '' if UNSAFE_CSS.search(content) or '\\' in content or contains_recipient(value, self.recipients) else value

    def attrs(self, attrs):
        return ''.join(f' {name}="{escape(value)}"' for name, value in attrs.items() if value is not None)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag in BLOCKED_TAGS:
            self.blocked.append(tag)
        if self.blocked:
            return
        if tag == 'style':
            self.in_style = True
            return
        if tag not in ALLOWED_TAGS and tag not in {'html', 'body', 'img'}:
            return
        safe = {name: value for name, value in attrs.items() if name in ATTRS and value is not None
                and not contains_recipient(value, self.recipients)}
        if 'style' in safe:
            safe['style'] = self.css(safe['style'])
        if tag == 'body':
            self.body_attrs = self.attrs(safe)
            self.in_body = True
            return
        if not self.in_body:
            return
        self.flush_text()
        if tag == 'img':
            src = attrs.get('src') or ''
            if not src.lower().startswith('cid:'):
                return
            cid = unquote(src[4:]).strip('<>').casefold()
            if cid not in self.attachments:
                return
            attachment = self.attachments[cid]
            if attachment is None:
                self.omitted += 1
                return
            filename, label = attachment
            safe.update(src='../assets/mail/' + filename, alt=safe.get('alt') or label)
            self.images.add(filename)
        elif tag == 'a':
            href = (attrs.get('href') or '').strip()
            if href and not contains_recipient(href, self.recipients):
                parsed = urlsplit(href)
                if href.startswith('#') or parsed.scheme in {'http', 'https', 'mailto', 'tel'}:
                    safe['href'] = href
                    if parsed.scheme:
                        safe.update(target='_blank', rel='noopener noreferrer')
        self.body.append(f'<{tag}{self.attrs(safe)}>')

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        self.handle_endtag(tag)

    def handle_endtag(self, tag):
        if self.blocked:
            if tag == self.blocked[-1]:
                self.blocked.pop()
            return
        if tag == 'style':
            self.in_style = False
        elif self.in_body:
            self.flush_text()
            if tag == 'body':
                self.in_body = False
            elif tag in ALLOWED_TAGS and tag not in VOID_TAGS:
                self.body.append(f'</{tag}>')

    def handle_data(self, data):
        if self.blocked:
            return
        if self.in_style:
            self.styles.append(self.css(data))
        elif self.in_body:
            self.text.append(data)

    def handle_entityref(self, name):
        self.handle_data('&' + name + ';')

    def handle_charref(self, name):
        self.handle_entityref('#' + name)

    def flush_text(self):
        if not self.text:
            return
        value = ''.join(self.text)
        self.text.clear()
        if contains_recipient(value, self.recipients):
            visible = unescape(value)
            for address in self.recipients:
                visible = re.sub(re.escape(address), '', visible, flags=re.I)
            value = escape(visible) if not contains_recipient(visible, self.recipients) else ''
        self.body.append(value)


def load_copies():
    sources = list(SOURCE.glob('*.eml'))
    mail_data, recipients = [], set()
    for name, (prefix, organizer, images) in MAILS.items():
        (source,) = [item for item in sources if item.name.startswith(prefix)]
        mail = BytesParser(policy=policy.default).parsebytes(source.read_bytes())
        for header in RECIPIENT_HEADERS:
            for value in mail.get_all(header, []):
                recipients.update(address.casefold() for address in EMAIL.findall(str(value)))
        mail_data.append((name, organizer, images, mail))
    if len(sources) != len(mail_data) or not recipients:
        raise ValueError('原件数量或收件人识别结果有误')

    copies, excluded = {}, set()
    for name, organizer, images, mail in mail_data:
        assets, attachments, seen = {}, {}, set()
        for part in mail.walk():
            filename = part.get_filename()
            if part.get_content_maintype() != 'image' or filename not in images:
                continue
            cid = str(part['Content-ID']).strip('<>').casefold()
            data = part.get_payload(decode=True)
            if not part['Content-ID'] or not data or filename in seen:
                raise ValueError(f'{name} 内嵌图片资料有误')
            seen.add(filename)
            attachments[cid] = images[filename]
            if images[filename] is None:
                excluded.add(hashlib.sha256(data).digest())
            else:
                assets[images[filename][0]] = data
        body = CopyBody(attachments, recipients)
        body.feed(mail.get_body(preferencelist=('html',)).get_content())
        body.close()
        if body.images != assets.keys() or seen != images.keys() or body.omitted != sum(image is None for image in images.values()):
            raise ValueError(f'{name} 的内嵌图片与正文映射不一致')
        subject = escape(str(mail['Subject']))
        # 与 v2 演示预设一致，沿用邮件 Date 折算的香港时间。
        received = mail['Date'].datetime.astimezone(HK).strftime('%Y年%m月%d日 %H:%M')
        original_styles = '\n'.join(body.styles)
        html = f"""<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="{CSP}">
<title>{subject}</title>
<style>{original_styles}</style>
<style>
  .mail-metadata {{ font: 1rem/1.45 system-ui, sans-serif; padding-bottom: .5rem; margin-bottom: 1rem; border-bottom: 1px solid #ddd; }}
  .mail-metadata h1 {{ font-size: 1.2rem; margin: 0 0 .5rem; }}
  .mail-metadata p {{ margin: .25rem 0; }}
  .mail-metadata, .mail-content {{ overflow-wrap: anywhere; }}
  .mail-content table, .mail-content img {{ max-width: 100% !important; }}
  .mail-content img {{ height: auto !important; }}
</style>
</head>
<body{body.body_attrs}>
<header class="mail-metadata">
<h1>{subject}</h1>
<p>发件单位：{escape(organizer)}</p>
<p>收件时间：{received}（香港时间）</p>
</header>
<main class="mail-content">{''.join(body.body)}</main>
</body>
</html>
"""
        check_rendered_mail(html, name, recipients)
        copies[DELIVERY / 'mail' / (name + '.html')] = html.encode('utf-8')
        copies.update((DELIVERY / 'assets' / 'mail' / filename, data) for filename, data in assets.items())
    return copies, recipients, excluded


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='比对副本并扫描交付目录，不写文件')
    args = parser.parse_args()
    copies, recipients, excluded = load_copies()
    recipient_bytes = tuple(address.encode('ascii') for address in recipients)
    for destination, content in copies.items():
        if not destination.resolve().is_relative_to(DELIVERY.resolve()):
            raise ValueError('副本路径超出交付目录')
        if not args.check and (not destination.is_file() or destination.read_bytes() != content):
            destination.parent.mkdir(parents=True, exist_ok=True)
            destination.write_bytes(content)
        if not destination.is_file() or destination.read_bytes() != content:
            raise ValueError(f'本地副本或图片不一致：{destination.name}')
    demo_mail = DELIVERY / 'demo' / 'seminar-demo.eml'
    for item in DELIVERY.rglob('*'):
        if not item.is_file():
            continue
        data = item.read_bytes()
        is_original_mail = item.suffix.lower() == '.eml' and item != demo_mail
        if is_original_mail or hashlib.sha256(data).digest() in excluded:
            raise ValueError('交付包含禁收的原件或图片')
        lowered = data.lower()
        has_recipient = any(address in lowered for address in recipient_bytes)
        if item.suffix.lower() in {'.html', '.js', '.md', '.css', '.txt', '.json'}:
            has_recipient = has_recipient or contains_recipient(data.decode('utf-8'), recipients)
        if has_recipient:
            raise ValueError(f'交付文件含收件人地址：{item.name}')
    print('核验通过：3 封 HTML、5 张内嵌图片。合成演示邮件通过检查，交付目录无原件、收件人地址和管樂團海报。')


if __name__ == '__main__':
    main()
