from functools import partial

from browser import window, document, html, svg
from tester import assert_raises

assert window.empty_list() == []
assert window.list1() == [1, 2, 'a', ['b']]
assert window.jsobj().to_dict() == {'a':1}

c = window.subscriptable.new('abracadabra')
assert len(c) == 11
assert c[2] == 'r'

Foo = window.get_constructor().new
assert Foo().foo == 'hi'

# test dynamic constructor creation
Constructor = window.base_class.extend().new
assert Constructor().name == 'base'
assert Constructor().extra == 'extra'

class A(html.DIV):
    def __init__(self, mybool):
        self.mybool = mybool

x = A(True)
assert x.mybool is True
x.mybool = False
assert x.mybool is False

y = A(False)
assert y.mybool == False

# test setting a callback function
f_called = False
def f(*args, **kwargs):
    global f_called
    f_called = True

element = document.getElementById('dom-test-element-id')
# test passing an additional argument after the callback f
element.addEventListener('click', f, True)
element.click()
assert f_called

# issue 2338
assert "yellow" in element.classList
assert "blue" not in element.classList
assert len(element.classList) == 2

# issue 829
# HTML attributes are case-insensitive
class A(html.DIV):
    def __init__(self):
        self.uV = 5
        self.f = 0.5
        self.Xyz = "mystring"
        self.zd = {"a": 3}
        self.long_int = 18446744073709552000

p = A()
assert not hasattr(p, "XYZ")
assert p.Xyz == "mystring"
assert p.uV == 5
assert p.f == 0.5
assert not hasattr(p, "uv")
assert p.zd == {"a": 3}
assert p.long_int == 18446744073709552000, p.long_int

# SVG attributes are case-sensitive
class B(svg.circle):
    def __init__(self):
        self.svg_uV = 6
        self.Abc = "anotherstring"

q = B()
assert q.svg_uV == 6
assert q.Abc == "anotherstring"
try:
    print('q.abc', q.abc)
    raise Exception("should have raised AttributeError")
except AttributeError:
    pass

# issue 888
import javascript
assert window.jsReturnsUndefined() is javascript.UNDEFINED

# issue 1327
num = document['banner_row'].attrs.get('test', 10)
assert num == 10

# issue 1384
class A(html.DIV):
    def __init__(self, s):
        self.myattr = s

x = A("Andy")
assert x.myattr == "Andy"
del x.myattr
assert not hasattr(x, "myattr")
try:
    del x.attrs
    raise Exception("should have raised AttributeError")
except AttributeError:
    pass

class B(svg.line):
    def __init__(self, s):
        self.myattr = s

y = B("Didier")
assert y.myattr == "Didier"
del y.myattr
assert not hasattr(y, "myattr")

# chained insertions
html.P() <= html.B() <= html.I("coucou")

# Brython-specific attributes
document <= (s := html.SPAN(style=dict(position="absolute", height="10px")))
for attr in ['abs_left', 'abs_top', 'top', 'width', 'height', 'width',
             'scrolled_left', 'scrolled_top']:
    assert isinstance(getattr(s, attr), int), getattr(s, attr)
assert s.inside(document)

# issue 1647
style={"background-color":"yellow", "display": "none"}
d = html.DIV("Hello world", style=style, id="mydiv")
document <= d

assert dict(d.attrs.items()) == {
  'style': 'background-color: yellow; display: none;',
  'id': 'mydiv'
}
assert set(d.attrs) == {"style", "id"}
assert set(d.attrs.keys()) == {"style", "id"}
assert set(d.attrs.values()) == {
    'background-color: yellow; display: none;',
    'mydiv'
}
assert "id" in d.attrs

# issue 2014
d.attrs["height"] = 4.5
assert d.attrs["height"] == "4.5", d.attrs["height"]

# set function as attribute
def func():
    pass

element.foo = func
assert element.foo == func

# issue 2245
elt = document['elt_with_dataset']
dataset = elt.dataset

# existing key
assert dataset['value'] == "coucou"
assert getattr(dataset, 'value') == "coucou"
assert 'value' in dataset

# absent key
assert elt.getAttribute('absent') is None

try:
    dataset['absent']
    raise Exception('should have raised KeyError')
except KeyError:
    pass
assert_raises(AttributeError, getattr, dataset, 'absent')
assert 'absent' not in dataset

# set new key
dataset.toto = "tutu"
assert dataset.toto == 'tutu'

assert dataset.to_dict() == {'value': 'coucou', 'toto': 'tutu'}

# issue 2489
assert not hasattr(document, 'closest')
assert_raises(AttributeError, exec, "document.closest", globals())

# issue 2495
target = document["test_closest_2495"]
assert target.closest('.test') is document['test_2495']

# issue 2692
body = document.select_one('body')
ifr = html.IFRAME(sandbox="")
body <= ifr
win = ifr.contentWindow
assert win is ifr.contentWindow
assert win == win
assert win != window
assert win
assert repr(win) == str(win)
# these attributes are available on a cross-origin window...
assert win.closed is False
assert win['closed'] is False
assert win.window is win
assert win.parent is window
assert win.postMessage('boo', '*') is None
assert callable(win.location.replace)
assert window.Array.of(win)[0] is win
# ...the other ones are not
assert not hasattr(win, 'document')
assert getattr(win, 'document', 'no access') == 'no access'
assert_raises(AttributeError, getattr, win.location, 'href')

# a window of the same origin supports the same operations as any Javascript
# object
ifr = html.IFRAME()
body <= ifr
win = ifr.contentWindow
assert win is ifr.contentWindow
assert win.window is win
assert isinstance(win.document.body, html.BODY)
win.x_2692 = 'a'
assert win.x_2692 == win['x_2692'] == win.eval('x_2692') == 'a'
assert 'x_2692' in win
assert 'x_2692' in list(win)
del win.x_2692
assert not hasattr(win, 'x_2692')
assert_raises(KeyError, lambda: win['x_2692'])

from browser import bind

events_2692 = []

@bind(win, 'test2692')
def handler_2692(ev):
    events_2692.append('browser.bind')

win.bind('test2692', lambda ev: events_2692.append('window.bind'))
win.dispatchEvent(window.Event.new('test2692'))
assert events_2692 == ['browser.bind', 'window.bind']

# issue 2748
body = document.select_one("body")
assert_raises(KeyError, body.closest, 'toto')

# issue 2689
clicks = []

def on_click(ev):
    clicks.append(ev.type)

class Clickable:
    def on_click(self, ev):
        clicks.append(ev.type)

clickable = Clickable()

for options in [False, True, {'capture': False}, {'capture': True}]:
    elt = html.DIV()
    elt.addEventListener('click', on_click, options)
    elt.addEventListener('click', clickable.on_click, options)
    elt.removeEventListener('click', on_click, options)
    elt.removeEventListener('click', clickable.on_click, options)
    assert elt.events('click') == []
    elt.click()
    assert clicks == [], options

# the same function can be bound with and without "capture"
elt = html.DIV()
elt.addEventListener('click', on_click, True)
assert_raises(TypeError, elt.removeEventListener, 'click', on_click, False,
    msg='missing callback for event click')
elt.addEventListener('click', on_click, False)
elt.removeEventListener('click', on_click, False)
elt.click()
assert clicks == ['click']
elt.removeEventListener('click', on_click, True)
elt.click()
assert clicks == ['click']

# unbind() also removes the functions bound with "capture"
clicks.clear()
for args in [('click', on_click), ('click',), ()]:
    elt = html.DIV()
    elt.bind('click', on_click, True)
    elt.unbind(*args)
    assert elt.events('click') == []
    elt.click()
    assert clicks == [], args

# unbind() called with *args, **kw
elt = html.DIV()
elt.bind('click', on_click)
partial(elt.unbind, 'click', on_click)()
elt.click()
assert clicks == []

print('all tests pass...')