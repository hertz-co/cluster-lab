"""Exercise download recovery with in-memory responses, never the user's cache."""
import hashlib
import importlib.util
import io
import shutil
import tempfile
import urllib.error
from pathlib import Path


class Reply(io.BytesIO):
    def __init__(self, body, status=200, **headers):
        super().__init__(body)
        self.status, self.headers = status, headers


def run(folder):
    source = Path(__file__).resolve().parents[1] / 'runtime' / 'fetch.py'
    copy = folder / 'project' / 'runtime' / 'fetch.py'
    copy.parent.mkdir(parents=True)
    shutil.copyfile(source, copy)
    spec = importlib.util.spec_from_file_location('test_download', copy)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    content = b'0123456789'
    digest = hashlib.sha256(content).hexdigest()
    dest = mod.CACHE / 'fixture'
    part = dest.with_suffix('.partial')

    def attempt(responses, expected_ranges, size=None):
        ranges = []

        def get(_url, _timeout, headers):
            ranges.append(headers.get('Range'))
            response = responses.pop(0)
            if isinstance(response, Exception):
                raise response
            return response

        mod.get = get
        mod.fetch(['fixture'], digest, dest, size)
        assert ranges == expected_ranges
        assert dest.read_bytes() == content and not part.exists()
        dest.unlink()

    # A completed but unrenamed file should not trigger any request.
    part.write_bytes(content)
    attempt([], [])
    # Short first read, incorrect resume response, then a valid 206.
    attempt([Reply(content[:4], **{'Content-Length': '10'}),
             Reply(content, 206, **{'Content-Range': 'bytes 0-9/10'}),
             Reply(content[4:], 206, **{'Content-Range': 'bytes 4-9/10'})],
            [None, 'bytes=4-', 'bytes=4-'])
    # The mirror cannot honor a stale range or returns 200 instead.
    part.write_bytes(b'stale')
    attempt([urllib.error.HTTPError('fixture', 416, '', {}, None), Reply(content)],
            ['bytes=5-', None])
    part.write_bytes(content[:3])
    attempt([Reply(content)], ['bytes=3-'], size=len(content))
    attempt([Reply(b'X' * 10), Reply(content)], [None, None], size=len(content))
    print('PASS  verified cache, interrupted transfer, range validation and checksum retry')


if __name__ == '__main__':
    with tempfile.TemporaryDirectory(prefix='clusterlab-download-') as temp:
        run(Path(temp))
