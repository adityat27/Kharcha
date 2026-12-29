/* Kharcha: runs before anything else, so the rupee from the opening picture stays exactly where it is while the app gets ready. */
(function () {
'use strict';
// iPhone leaves the clock's height out of innerHeight, though the app is drawn there too
window.fullHeight = function () { var s = document.getElementById('safe'), t = s ? parseFloat(getComputedStyle(s).paddingTop) || 0 : 0; return navigator.standalone === true && t > 20 && innerWidth < innerHeight ? Math.max(innerHeight, screen.height) : innerHeight; };
document.documentElement.style.setProperty('--full', window.fullHeight() + 'px');
var f = document.getElementById('first'); if (f && innerWidth > 500) f.remove();
})();
