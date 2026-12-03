(function () {
  var STORAGE_KEY = 'voxstudio.settings.v2';
  var theme = 'dark';
  try {
    var raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && (parsed.theme === 'light' || parsed.theme === 'dark')) {
        theme = parsed.theme;
      }
    }
  } catch (_err) {}
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
})();
