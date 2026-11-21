import unittest

from automation.pixabay.download_music import MusicFilters, build_search_url


class DownloadMusicTests(unittest.TestCase):
    def test_build_search_url_uses_philosophy_defaults(self):
        url = build_search_url(MusicFilters())
        self.assertIn("/music/search/theme/music%20for%20videos/", url)
        self.assertIn("duration=30-120", url)

    def test_build_search_url_keeps_explicit_filters(self):
        url = build_search_url(
            MusicFilters(
                genre="ambient",
                mood="peaceful",
                movement="slow",
                duration="0-30",
                theme=None,
                query="ambient piano",
            )
        )
        self.assertIn("/music/search/ambient%20piano/", url)
        self.assertIn("genre=ambient", url)
        self.assertIn("mood=peaceful", url)
        self.assertIn("movement=slow", url)
        self.assertIn("duration=0-30", url)


if __name__ == "__main__":
    unittest.main()
