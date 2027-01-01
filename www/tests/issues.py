from tester import assertRaises, assert_raises


try:
    __BRYTHON__
except:
    __BRYTHON__ = None

try:
    parser_to_ast = hasattr(__BRYTHON__, 'parser_to_ast')
    gen_parser = hasattr(__BRYTHON__, 'py_tokens')
except:
    parser_to_ast = gen_parser = None
# issue 5
assert(isinstance(__debug__, bool))

# issue #6 : unknown encoding: windows-1250
s = "Dziś jeść ryby"
b = s.encode('windows-1250')
assert b == b'Dzi\x9c je\x9c\xe6 ryby'
assert b.decode('windows-1250') == "Dziś jeść ryby"

# issue #7 : attribute set on module is not available from inside the module
import inject_name_in_module
inject_name_in_module.xxx = 123
assert inject_name_in_module.xxx == 123
# XXX temporarily comment next line
#assert inject_name_in_module.yyy() == 246

# issue #15 in PierreQuentel/brython
class a(object):
    def __init__(self):
        self.x = 9

a.__init__

class b(a):

    def __init__(s):
        super().__init__()
        assert s.x == 9

z = b()

# issue 12
x = {'a': 1}
assert 'a' in x

class ToDir:

    def init(self):
        pass

instanceToDir = ToDir()

dictToDir = ({k: getattr(instanceToDir, k)
    for k in dir(instanceToDir) if '__' not in k})

castdictToDir={str(k): getattr(instanceToDir, k)
    for k in dir(instanceToDir) if '__' not in k}

assert 'init' in castdictToDir, \
    'init not in castdictToDir: %s' % list(dictToDir.keys())
assert castdictToDir["init"] == instanceToDir.init , \
    'init not init method: %s' % castdictToDir["init"]
assert 'init' in dictToDir, \
    'init not in dictToDir: %s' % list(dictToDir.keys())
assert dictToDir["init"] == instanceToDir.init , \
    'init not init method: %s' % dictToDir["init"]

# issue 32
assert 5 < 10 < 5 * 10 < 100

# issue 16 : isolate Python Namespacing
i = 5
def foo():
    def bar():
        return i
    res = []
    for i in range(5):
        res.append(bar())
    return res
assert foo() == [0, 1, 2, 3, 4]

# issue 82 : Ellipsis literal (...) missing
def f():
    ...

# issue 83
import sys
assert sys.version_info > (3, 0, 0)
assert sys.version_info >= (3, 0, 0)

assert not sys.version_info == (3, 0, 0)
assert sys.version_info != (3, 0, 0)

assert not sys.version_info < (3, 0, 0)
assert not sys.version_info <= (3, 0, 0)

# issue #100
class A:

    if True:
        def aaa(self, x):
            return x

class B(A):

    if True:
        def aaa(self, x):
            return super().aaa(x)

b = B()
assert b.aaa(0) == 0

# issue 108
def funcattrs(**kwds):
    def decorate(func):
        func.__dict__.update(kwds)
        return func
    return decorate

class C(object):
    @funcattrs(abc=1, xyz="haha")
    @funcattrs(booh=42)
    def foo(self):
        return 42

assert C().foo() == 42
assert C.foo.abc == 1
assert C.foo.xyz == "haha"
assert C.foo.booh == 42

# issue 121
def recur(change_namespace=0):
    if change_namespace:
        x = 2
        return
    else:
        x = 1
    def nested():
        return x
    recur(change_namespace=1)
    return nested()

assert recur() == 1

#issue 131
import time

def comp_times(x, y):
    for attr in dir(x):
        if attr.startswith('tm_'):
            vx = getattr(x, attr)
            vy = getattr(y, attr)
            if attr == 'tm_zone' and vx in ['UTC', None] \
                    and vy in ['UTC', None]:
                continue
            if vx in [0, None] and vy in [0, None]:
                continue
            if vx != vy:
                print('attr', attr, 'not equal', vx, vy)
                return False
    return True

target = time.struct_time([1970, 1, 1, 0, 0, 0, 3, 1, 0])
assert len(target) == 9
gmt = time.gmtime(0)
assert comp_times(time.gmtime(0), target)
target = time.struct_time([1970, 1, 1, 0, 1, 40, 3, 1, 0])
assert comp_times(time.gmtime(100), target)
target = time.struct_time([2001, 9, 9, 1, 46, 40, 6, 252, 0])
assert comp_times(time.gmtime(1000000000), target)

try:
    time.asctime(1)
except TypeError:
    pass
except:
    ValueError("Should have raised TypeError")
try:
    time.asctime((1, 2, 3, 4))
except TypeError:
    pass
except:
    ValueError("Should have raised TypeError")
assert time.asctime(time.gmtime(0)) == 'Thu Jan  1 00:00:00 1970'
assert time.asctime(tuple(time.gmtime(0))) == 'Thu Jan  1 00:00:00 1970'

# issue 137
codeobj = compile("3 + 4", "<example>", "eval")
assert eval(codeobj) == 7

x = 7
codeobj = compile("x + 4", "<example>", "eval")
assert eval(codeobj) == 11

# traceback objects
import types

try:
    raise ValueError
except ValueError:
    tb = sys.exc_info()[2]
    assert isinstance(tb, types.TracebackType)

# repr of type(None)
assert repr(type(None)) == "<class 'NoneType'>"

# nonlocal
def f():
    def g():
        nonlocal t
        return t
    t = 1
    return g

assert f()() == 1

def f():
    k = 1
    def g():
        def r():
            nonlocal k
            return k + 1
        return r()
    return g()

assert f() == 2

# hashable objects
class X:

    def __hash__(self):
        return hash(1.0)

    def __eq__(self, other):
        return other == 1

a = {1: 'a', X(): 'b'}
assert a == {1: 'b'}
assert X() in a
assert a[X()] == 'b'

class X:

    def __hash__(self):
        return hash('u')

a = {'u': 'a', X(): 'b'}
assert set(a.values()) == {'a', 'b'}
assert not X() in a

b = {'u': 'a'}
assert not X() in b

class X:

    def __hash__(self):
        return hash('u')

    def __eq__(self, other):
        return other == 'u'

a = {'u': 'a', X(): 'b'}
assert a == {'u': 'b'}
assert X() in a
assert a[X()] == 'b'

# issue 176
x = [1, 2, 3]
assert sum(-y for y in x) == -6

# issue 186
source = [0, 1, 2, 3]
total = sum(source.pop() for _ in range(len(source)))
assert total == 6, "expected 6 but instead was %d" % total

# issue 177
ModuleType = type(sys)
foo = ModuleType("foo", "foodoc")
assert foo.__name__ == "foo"
assert foo.__doc__ == "foodoc"

# issue 203
def f(z):
    z += 1
    return z

x = 1.0
assert x != f(x)

# issue 207
for x in range(0x7ffffff0, 0x8000000f):
    assert x & x == x, "%s & %s == %s" % (hex(x), hex(x), hex(x & x))
    assert x | x == x, "%s | %s == %s" % (hex(x), hex(x), hex(x | x))

for x in range(0x17ffffff0, 0x17fffffff):
    assert x & x == x, "%s & %s == %s" % (hex(x), hex(x), hex(x & x))
    assert x | x == x, "%s | %s == %s" % (hex(x), hex(x), hex(x | x))

# issue 208
a = 5
assert globals().get('a')  == 5

# not an official issue
class Cmp:
    def __init__(self,arg):
        self.arg = arg

    def __repr__(self):
        return '<Cmp %s>' % self.arg

    def __eq__(self, other):
        return self.arg == other

a = Cmp(1)
b = Cmp(1)

assert a == b
assert not (a != b)


# bug with property setter
class Test:

    @property
    def clicked(self):
        return self.func

    @clicked.setter
    def clicked(self, callback):
        self.func = callback

t = Test()
t.clicked = lambda x: x+7 #"clicked"
assert t.clicked(7) == 14

# issue 249
x = [a.strip() for a in [
  " foo ",
  " bar ",
]]
assert x == ['foo', 'bar']

# issue 250
assert 2 ** 3 ** 4 == 2417851639229258349412352

# issue 258
a = [1, 2, 3]
b, *c = a
assert c == [2, 3]

# issue 261 (__slots__)
class A:
    __slots__ = 'x',

A.x
a = A()
a.x = 9
assert a.x == 9
try:
    a.y = 0
except AttributeError:
    pass
except:
    raise


# issue 279
x = 0

if False:
    x += 2
    x += 3

for n in range(2):
    x += 1
    x += 1

assert x == 4

# issue 280
for n in range(5):
    pass

assert n == 4

#issue 297
assert type((1,) * 2) == tuple

# issue 298
n = 1
for n in range(n):
    pass
assert n == 0

# issue 301
t = 1, 2
assertRaises(AttributeError, getattr, t, "__setitem__")

# issue 307
x = 1
assertRaises(AttributeError, setattr, x, '__add__', 1)
assertRaises(AttributeError, setattr, x, 'y', 1)

# issue 310
assert 4 in range(5)
assert 4 in range(0, 5, 2)
assert not 1 in range(0, 5, 2)

assert 1 in range(10, 0, -1)
assert 10 in range(10, 0, -1)
assert not 1 in range(10, 0, -2)
assert not 0 in range(10, 0, -2)

# issue 316
class Test():

    def __pos__(self):
        return 'plus'

    def __neg__(self):
        return 'minus'

    def __invert__(self):
        return 'invert'


a = Test()
assert +a == 'plus'
assert -a == 'minus'
assert ~a == 'invert'

for x in 1, 1.2, 1 + 2j, 2 ** 54:
    assert +x == x

assert -True == -1

# issue 317
assert eval("-1") == -1

# issue 322
a = 0000
b = int(00)
c = 000 + 1
d = 0000 * 10
assert a == 0
assert b == 0
assert c == 1
assert d == 0

# unpacking in target list
for a, *b in [[1, 2, 3]]:
    assert a == 1
    assert b == [2, 3]

# issue 327
def f():
    a += 1

assertRaises(UnboundLocalError, f)

def f():
    a = a + 1

assertRaises(UnboundLocalError, f)

a = 3

def plus():
    print(a)
    a = 7

assertRaises(UnboundLocalError, plus)

def plus():
    global axd
    print(axd)

assertRaises(NameError, plus)

def f():
    for i in 1, 2:
        if i == 2:
            x = a
        else:
            a = 1
    return x

assert f() == 1

def f():
    for i in 1, 2:
        if i == 2:
            a += 1
        else:
            a = 1
    return a

assert f() == 2

# issue 335
def f():
    "hello"("3")

assertRaises(TypeError, f)

# issue 342
try:
    from .spam import eggs
except ImportError as ie:
    assert str(ie) == \
        "attempted relative import with no known parent package"

# issue 343
a76gf = 0

def f():
    a76gf = 1
    def g():
        nonlocal a76gf
        a76gf = a76gf + 1
        return a76gf
    assert g() == 2
f()

# issue 344
def f():
    a2fx = 1
    def g():
        nonlocal a2fx
        a2fx = 2
    g()
    assert a2fx == 2
f()

# issue 347
from abc import ABCMeta, abstractmethod

class interface(metaclass=ABCMeta):

    @abstractmethod
    def test(self):
        return


class implementation(interface):

    def test(self):
        return


i = implementation()

assert isinstance(i, implementation)
assert isinstance(i, interface)

# classes with abstract methods can't be instanciated
class A(metaclass=ABCMeta):
    @abstractmethod
    def foo(self): pass

assertRaises(TypeError, A)

# same for subclasses
class B(A):
    pass

assertRaises(TypeError, B)

# class C overrides foo so it has no abstract method, it can have instances
class C(A):

    def foo(self):
        return 42

assert C().foo() == 42

# issue 348
x, y = y, x = 2, 3
assert x, y == (3, 2)

# issue 355
class kk:

    def __init__(self, enum):
        pass


lambda enum: enum

def foo(enum): pass

# issue 360
assert "André".isidentifier()

# issue 363
a = float('nan')
b = 1
c = a - b

# issue 371
assert (not 'x' in ['x', 'y'] and 2 == 1) == False

# issue 375
def f():
    "test" %3

assertRaises(TypeError, f)

# issues 387 and 388
class A():
    pass

class B():
    pass

a1 = A()
a2 = A()

assert hash(A) != hash(B)
assert hash(A) != hash(a1)
assert hash(A) != hash(a2)

class A():
    pass

class B():
    pass

d = {A: "class A"}

def test():
    d[B]

assertRaises(KeyError, test)

# issue 389
gen = (n * n for n in range(10))
assert list(gen) == [0, 1, 4, 9, 16, 25, 36, 49, 64, 81]
assert list(gen) == []

# issue 391
def f():
    ["a"] + 5

assertRaises(TypeError, f)

# sum with booleans
assert sum([True, False]) == 1
assert 1.2 + True == 2.2

# issue #392
class A:

  def __init__(self):
    self.b = [1 for n in range(10)]
    self.b[3] = 0


eval = A()

assert [c for c in range(10) if eval.b[c] == 0] == [3]

# restore original "eval"
eval = __builtins__['eval']

# issue 412
assert not True and not False or True
assert False and not False or True
assert False and not False or not False
assert False and not True or True
assert False and not True or not False
assert not True and not True or True
assert not True and not True or not False
assert not True and not False or True
assert not True and not False or not False

# set attribute __doc__ of a function
def test():
    """original text"""
    pass

assert test.__doc__ == """original text"""
test.__doc__ = "new text"
assert test.__doc__ == "new text"

# issue 443
class Pepe:

    def __getitem__(self, arg):
        return arg


pepe = Pepe()

assert pepe[0:1] == slice(0, 1)

assert pepe[1, 0, 0:10:2] == (1, 0, slice(0, 10, 2))
assert pepe[0, 0:10:1] == (0, slice(0, 10, 1))
assert pepe[0, 0] == (0, 0)
assert pepe[0, :] == (0, slice(None, None, None))
assert pepe[0, 1, 1, 1, 2, 3, 4, :] == \
    (0, 1, 1, 1, 2, 3, 4, slice(None, None, None))

# issue 448
d = {0 : [1]}
d[0] += [2]
assert d == {0: [1, 2]}

# issue 449
a = [[1]]
a[0] += [2]
assert a == [[1, 2]]

# issue 450
assert True == True
assert True != False
assert False == False
assert not (True == None)
assert True != None

# issue 465
class A:

    def __init__(self, value):
        self.value = value

    def __enter__(self):
        return self

    def __exit__(self, *args):
        pass

    def __str__(self):
        return str(self.value)


a = A(1)
with a as x:
    assert str(x) == "1"

with A(2) as x:
    assert str(x) == "2"

with A(3):
    pass

# ternary is an expression
a = eval('1 if 3 == 4 else 0')
assert a == 0

# issue 480
def test(throw=True):
    pass

test(throw=False)

# issue 485
class Test:

    pass

a = Test()
b = Test()
d = {a: 1, b: 2}

assert d[a] == 1
assert d[b] == 2

# issue 481
flag = False

def extend_instance(obj, cls):
    """
        Apply mixins to a class instance after creation
        (thanks http://stackoverflow.com/questions/8544983/dynamically-mixin-a-base-class-to-an-instance-in-python)
    """

    base_cls = obj.__class__
    base_cls_name = obj.__class__.__name__
    obj.__class__ = type("Extended"+base_cls_name, (cls,base_cls),{})

class Mixin(object):

    def __setattr__(self, name, value):
        if not name.startswith('_'):
            #print("Mixin setting", name, "to", value, super().__setattr__)
            super().__setattr__(name,value)
        else:
            super().__setattr__(name,value)


class Test:

    def __init__(self):
        self._dct={}

    def __setattr__(self, name, value):
        global flag
        if not name.startswith('_'):
            self._dct[name] = value
            flag = True
        else:
            super().__setattr__(name, value)

    def __getattr__(self):
        if not name.startswith('_'):
            return self._dct[name]
        else:
            return getattr(self, name)

t = Test()
extend_instance(t, Mixin)
t.c = 20
assert flag

# bug in comprehensions
a = [1, 2]
b = [3, 4]
odd = [x for x in a + b if x % 2]
assert odd == [1, 3]

# issue 506
class TestRound:

    def __round__(self, n=None):
        if n is None:
            return 10
        else:
            return n


tr = TestRound()

assert type(round(3.0)) == int, \
    "Round called without second argument should return int"
assert type(round(3.1111, 3)) == float, \
    "Round called without second argument should return same type as first arg"
assert type(round(3.0, 0)) == float, \
    "Round called without second argument should return same type as first arg"
assert round(3.1111, 3) == 3.111
assert type(round(0, 3)) == int, \
    "Round called without second argument should return same type as first arg"
assert round(tr, 3) == 3, \
    "Round called on obj with __round__ method should use it"
assert round(tr) == 10, \
    "Round called on obj with __round__ method should use it"

# Bankers rounding (issue #513)
assert round(-9.5) == -10
assert round(-0.5) == 0
assert round(2.5) == 2
assert round(9.5) == 10
assert round(100.5) == 100

# issue 523
borders_distance = [(-5, 0), (4, 0), (0, -3), (0, 4)]
mx, my = min(borders_distance, key=lambda m: abs(m[0] + m[1]))
assert (mx, my) == (0, -3)

# issue 500
order = []
try:
    order.append('try')
except KeyError as exc:
    order.append('except')
else:
    order.append('else')
finally:
    order.append('finally')

assert order == ['try', 'else', 'finally']

# issue 542
def test(*args):
    return args

a01 = [0, 1]

assert test(*a01, 2, 3) == (0, 1, 2, 3)

args = a01 + [2, 3]
assert test(*args) == (0, 1, 2, 3)

def test(**kw):
    return kw

d1 = {'x': 2}
d2 = {'y': 3}
assert test(u=1, **d1, **d2) == {'u': 1, 'x': 2, 'y': 3}

# issue 545
k = 3
nb = 0
for k in range(k):
    nb += 1
assert nb == 3

# issue 547
a = (1,)
b = a
a += (2,)
assert b == (1,)

# issue 549
a = 5.0
a **= 2
assert a == 25.0
a //= 25
assert a == 1.0

# issue 550
assert True & False is False
assert True | False is True
assert True ^ False is True

# issue 551
y = -1;
assert y == -1

# issue 553
sxz = 'abc'
assert [sxz for sxz in sxz] == ['a', 'b', 'c']
assert {sxz for sxz in sxz} == {'a', 'b', 'c'}
assert {sxz: sxz for sxz in sxz} == {'a': 'a', 'b': 'b', 'c': 'c'}
g = (sxz for sxz in sxz)
assert list(g) == ['a', 'b', 'c']

# issue 554
nbcalls = 0
def f():
    global nbcalls
    nbcalls += 1

def g(unused_arg=f()):
    pass

assert nbcalls == 1

# issue 499
data = [1, 2, 3]
data = (item for item in data)
assert list(data) == [1, 2, 3]

# issue 557
from math import sin, log

class N:

    def __float__(self):
        return 42.0


num = N()
assert sin(num) == -0.9165215479156338
assert log(num) == 3.7376696182833684

# issue 560
class Base:

    @classmethod
    def test(cls):
        return cls


class Derived(Base):

    def __init__(self):
        pass


assert Derived.test() == Derived
d = Derived()
assert d.test() == Derived

# issue 563
assert str(False + False) == '0'
assert False + True == 1
assert True + True == 2

# issue 572: sort should be stable
words = ["Bed", "Axe", "Cat", "Court", "Axle", "Beer"]
words.sort()
words.sort(key=len, reverse=True)

assert words == ['Court', 'Axle', 'Beer', 'Axe', 'Bed', 'Cat']

# chained comparisons
x = 0

def impure():
  global x
  x += 1
  return x

assert 0 < impure() <= 1

# issue 576
class Patched:
    def method(self, first="patched1", second="patched2"):
        return(first, second)


class Patcher:

    def __init__(self):
        Patched.method = self.method  # monkey patches with instantiated method

    def method(self, first="patcher1", second="patcher2"):
        return(first, second)


Patched.method = Patcher.method  # monkey patches with non instantiated method
assert ("tester1", "patcher2") == Patched().method("tester1")
Patcher()
assert ("tester1", "patcher2") == Patched().method("tester1"), \
    "instead returns %s %s" % Patched().method()

# issue 578

try:
    raise 1
except TypeError:
    pass

class A:
    pass

try:
    raise A()
except TypeError:
    pass

def test():
    return IOError()

try:
    raise test()
except IOError:
    pass

# issue 582
def nothing():
    a = lambda: 1 \
        or 2
    return a()

assert nothing() == 1

# issue 501
class Test:
    def __iter__(self):
        self._blocking = True
        yield self

def test_yield():
    b = yield from Test()
    return b

test = []
for b in test_yield():
    test.append(b)

assert test[0]._blocking is True

# issue 588
def yoba(a, b):
    return a + b

assertRaises(TypeError, yoba, 1, 2, 3)

# issue 592
assert pow(97, 1351, 723) == 385

# issue 595
assert float(True) == 1.0

# issue 598
class A(object):

    __slots__ = "attr"

    def __init__(self, attr=0):
        self.attr  = attr


a = A()

# issue 600
class A:

    def __eq__(self, other):
        return True


class B(A):

    def __eq__(self, other):
        return False


# check that B.__eq__ is used because B is a subclass of A
assert A() != B()
a = A()
b = B()
assert a != b
assert b != a

# issue 604
class StopCompares:

    def __eq__(self, other):
        return 1 / 0


checkfirst = list([1, StopCompares()])
assert(1 in checkfirst)

# issue 615
class A:
    spam = 5

assertRaises(TypeError, A, 5)

try:
    class A(spam="foo"):
        pass
    raise AssertionError("should have raised TypeError")
except TypeError:
    pass


# issue 649
class test:

    def test(self):
        return 1


assert test().test() == 1

# issue 658
kk = [i for i in [
        1,  # 1st quadrant
        2
]]
assert kk == [1, 2]

kk = (i for i in [
        1, # a comment
        2
])
assert list(kk) == [1, 2]

# issue 663
a = {}
a[5] = b = 0
assert a[5] == 0

# issue 659
class A:
    def x(self):
        pass

assert A().x.__name__ == "x"
assert A.x.__name__ == "x"

# issue 669
assert 0.1 is 0.1
assert not(1 is 1.0)

# issue 673
class A:

    __z = 7

    def __init__(self):
        self.__x = 20


a = A()
assert a._A__x == 20
assert a._A__z == 7

class Mapping:

    def __init__(self, iterable):
        self.items_list = []
        self.__update(iterable)

    def update(self, iterable):
        for item in iterable:
            self.items_list.append(item)

    __update = update   # private copy of original update() method


class MappingSubclass(Mapping):

    def update(self, keys, values):
        # provides new signature for update()
        # but does not break __init__()
        for item in zip(keys, values):
            self.items_list.append(item)


mapping = Mapping(range(3))
mapping.update(range(7, 10))
assert mapping.items_list == [0, 1, 2, 7, 8, 9]

map2 = MappingSubclass(range(3))
map2.update(['a', 'b'], [8, 9])
assert map2.items_list == [0, 1, 2, ('a', 8), ('b', 9)]

class B:

    def __print(self, name):
        return name


assert B()._B__print('ok') == 'ok'

# issue 680
class A:

    def __getattribute__(self, name):
        return super().__getattribute__(name)

    def test(self):
        return 'test !'


assert A().test() == "test !"

# issue 681
found = [x for x in ['a', 'b', 'c']
                     if x and not x.startswith('-')][-1]
assert found == 'c'

assert [0, 1][-1] == 1
assert {-1: 'a'}[-1] == 'a'

# issue 691
class C(object):
    pass

c1 = C()
c1.x = 42
assert c1.__dict__['x'] == 42
c1.__dict__.clear()
assert c1.__dict__ == {}

class C(object):
    pass
c2 = C()
c2.x = 42
c2.__dict__ = dict()
assert c2.__dict__ == {}

try:
    c2.__dict__ = 6
except TypeError:
    pass

# issue 699
def members(obj):
    for m in dir(obj):
        getattr(obj, m)

members(int)

class Foo:
    def foo(self):
        pass


members(Foo)

# issue 701
assert type((1, 2, 3)[:0]) == tuple
assert type((1, 2, 3)[1:2:-1]) == tuple
assert type((1, 2, 3)[0:2]) == tuple

# generalised unpacking for function calls
def f(*args, **kw):
    return args, kw

res = f(3, *[1, 8], 5, y=2, **{'a': 0}, **{'z': 3})
assert res[0] == (3, 1, 8, 5)
assert res[1] == {'y': 2, 'a': 0, 'z': 3}

# issue 702
def f():
    return

try:
    f > 5
    raise Exception("should have raised TypeError")
except TypeError:
    pass

try:
    min <= 'a'
    raise Exception("should have raised TypeError")
except TypeError:
    pass

import random
try:
    random.random < 1
    raise Exception("should have raised TypeError")
except TypeError:
    pass

class A:
    pass

try:
    A < 'x'
    raise Exception("should have raised TypeError")
except TypeError:
    pass

# issue 729
head, *tail = 1, 2, 3
assert tail == [2, 3]

# issue 743
def test(msg = 'a', e_type: int = 10):
    pass

# issue 751
class Z: pass

try:
    (10, Z()) <= (10, Z())
    raise Exception("should have raised TypeError")
except TypeError:
    pass

try:
    a = [100, 100, 100, 100, 100, 70, 100, 100, 70, 70, 100,
     70, 70, 70, 100, 70, 70, 100, 70, 70, 70, 70, 100, 70,
     70, 70, 70, 70, 100, 70, 70, 70, 100, 70, 70, 70, 70,
     70, 70, 100]
    b = [(v, Z()) for v in a]
    sorted(b, reverse=True)
    raise Exception("should have raised TypeError")
except TypeError:
    pass

# issue 753
# cf. https://github.com/mziccard/node-timsort/issues/14
a = [1.0, 1.0, 1.0, 1.0, 1.0, 0.5, 1.0, 0.5, 0.5, 1.0,
     0.5, 0.5, 0.5, 1.0, 0.5, 0.5, 0.5, 0.5, 1.0, 0.5,
     0.5, 0.5, 0.5, 0.5, 1.0, 0.5, 1.0, 0.5, 0.5, 0.5,
     0.6, 1.0]

a.sort()
for i in range(len(a) - 1):
    assert a[i] <= a[i + 1]


# issue 755
assert '{}'.format(int) == "<class 'int'>"

class C:
    pass

assert '{}'.format(C) == "<class '__main__.C'>"


# issue 760
class A(object):

   def __str__(self):
       return "an A"


class B(A):

    def __repr__(self):
       return '<B>()'


b = B()
assert str(b) == "an A"

# issue 761
class A:

    def __str__(self):
        return 'an A'


assert '{0}'.format(A()) == 'an A'

# issue 776
def f():
    d = {
        a: b
        for k in keys
        if k not in (
            "name",
        )  # comment
    }

# issue 778
import os
if __BRYTHON__:
    assertRaises(NotImplementedError, os.listdir)

# issue 780
def g():
    print(xtr) # should crash, of course

def f():
    xtr = 42
    g()

assertRaises(NameError, f)

# issue 781

# can't call strings
assertRaises(TypeError, 'a')
assertRaises(TypeError, 'a', 1)
assertRaises(TypeError, 'a', {'x': 1})

# can't call lists
t = [1, 2]
assertRaises(TypeError, t)
assertRaises(TypeError, t, 1)
assertRaises(TypeError, t, {'x': 1})

# can't call dicts
d = {1: 'a'}
assertRaises(TypeError,d)
assertRaises(TypeError, d, 1)
assertRaises(TypeError, d, {'x': 1})

# issue 782
class Greetings:

    default = None

    def hello(self):
        return "Hello!"


_func_body = """\
def {name}():
    if {obj} is None:
        {obj} = {init}
    return {obj}.{name}()
"""

def_str = _func_body.format(obj='Greetings.default',
    init='Greetings()', name="hello")
exec(def_str, globals())

assert hello() == "Hello!"

# issue 801
class L:

    def __init__(self):
        self._called = 0

    def get_list(self):
        self._called += 1
        return [0]


l = L()

for i in l.get_list():
    pass

assert l._called == 1

# issue 808
class A:
  pass


class B(object):

    def __init__(self, *args, **kwargs):
        self.res = None

    def __setattr__(self, *args, **kwargs):
        res = None
        if len(args) == 2 and hasattr(self, args[0]):
            old = getattr(self, args[0])
            new = args[1]
            res = super(B, self).__setattr__(*args, **kwargs)
        else:
            res = super(B, self).__setattr__(*args, **kwargs)
        return res


class C(B,A):
  pass


c = C()

"""
import ipaddress
assert repr(ipaddress.ip_address('192.168.0.1')) == "IPv4Address('192.168.0.1')"
assert repr(ipaddress.ip_address('2001:db8::')) == "IPv6Address('2001:db8::')"
"""
# issue 811
try:
    exec("a + b = 1")
    raise Exception("should have raised SyntaxError")
except SyntaxError:
    pass

# issue 813
class A:

    def __radd__(self, other):
        return 99

    def __rmul__(self, other):
        return 100


assert [5] + A() == 99
assert [6] * A() == 100

# issue reported on the Google Group
# https://groups.google.com/forum/?fromgroups=#!topic/brython/U6cmUP9Q6Y8
class ndarray:

  def __getitem__(self, val):
    return val


t = ndarray()

assert slice(1, 5, None) == slice(1, 5, None)
assert t[1:5, 7] == (slice(1, 5, None), 7)

# test attribute __code__.co_code of functions
def f():
    print(10)

if __BRYTHON__:
    assert f.__code__.co_code.startswith("function f")

# Regression introduced in 6888c6d67b3d5b44905a09fa427a84bef2c7b304
class A:
    pass

global_x = None
def target(x=None):
    global global_x
    global_x = x

obj_dict = A().__dict__
obj_dict['target_key'] = target
obj_dict['target_key'](x='hello')

assert global_x == 'hello'

# issue 835
x = 0

class A:

    assert x == 0

    def x(self):
        pass

    assert callable(x)


# issue 836
def f():
    if False:
        wxc = 0
    else:
        print(wxc)

assertRaises(UnboundLocalError, f)

def g():
    if False:
        vbn = 0
    print(vbn)

assertRaises(UnboundLocalError, f)

# issue 838
import sys
assert type(random) == type(sys)

# issue 843
try:
    raise FileNotFoundError()
except FloatingPointError:
    assert False
except FileNotFoundError:
    assert sys.exc_info()[0] == FileNotFoundError

# Test exception raising with and without parens for
# custom and builtin exception types
class CustomException(Exception):
    pass


try:
    raise Exception()
except Exception:
    pass

try:
    raise Exception
except Exception:
    pass

try:
    raise CustomException()
except CustomException:
    pass

try:
    raise CustomException
except CustomException:
    pass

# Make sure that accessing tb.tb_next doesn't lead to an infinite loop
try:
    raise Exception()
except:
    (_, _, tb) = sys.exc_info()
    while tb:
        tb = tb.tb_next


# PEP 448
assert dict(**{'x': 1}, y=2, **{'z': 3}) == {"x": 1, "y": 2, "z": 3}
try:
    d = dict(**{'x': 1}, y=2, **{'z': 3, 'x': 9})
    raise Exception("should have raised TypeError")
except TypeError:
    pass

r = range(2)
t = *r, *range(2), 4
assert t == (0, 1, 0, 1, 4)

t = [*range(4), 4]
assert t == [0, 1, 2, 3, 4]

assert {*range(4), 4} == {0, 1, 2, 3, 4}
assert {*[0, 1], 2} == {0, 1, 2}
assert {*(0, 1), 2} == {0, 1, 2}
assert {4, *t} == {0, 1, 2, 3, 4}

assert {'x': 1, **{'y': 2, 'z': 3}} == {'x': 1, 'y': 2, 'z': 3}

assert {'x': 1, **{'x': 2}} == {'x': 2}
assert {**{'x': 2}, 'x': 1} == {'x': 1}

assertRaises(SyntaxError, exec, "d = {'x': 1, *[1]}")
assertRaises(SyntaxError, exec, "d = {'x', **{'y': 1}}")
assertRaises(SyntaxError, exec, "d = {*[1], 'x': 2}")
assertRaises(SyntaxError, exec, "d = {**{'x': 1}, 2}")
assertRaises(SyntaxError, exec, "t = *range(4)")

# issue 909
t1 = [*[1]]
assert t1 == [1]
t2 = [*(1, 2)]
assert t2 == [1, 2]

# issue 854
class A(object):

    def __init__(self):
        self.x = 0

    def f():
        pass


class B(A): pass

assert 'f' in dir(A)
assert 'f' in dir(B)

assert 'x' in dir(A())
assert 'x' in dir(B())

# issue 869
class A(object):

    def __init__(self):
        self.value = 0

    def __iadd__(self, val):
        self.value += val
        return self.value


class B(object):
    def __init__(self):
        self.a = A()


b = B()
b.a += 10
assert b.a == 10

# issue 873
str(globals())

# issue 883
for _ in range(2):
    for _ in range(2):
        pass

# issue 900
"".format(**globals())


# issue 923
v = 1
del v
try:
    print(v)
    raise Exception("should have raised NameError")
except NameError:
    pass

hello = {"a": 1, "b": 2}
del(hello["a"]) # with parenthesis
assert len(hello) == 1

# issue 925
class A():

    def __lt__(self, other):
        return 1

    def __gt__(self, other):
        return 2


assert (1 < A()) == 2
assert (A() < 1) == 1

# issue 936
assert not (2 == "2")
assert 2 != "2"
assert not ("2" == 2)
assert "2" != 2

try:
    2 <= "2"
except TypeError as exc:
    assert "<=" in exc.args[0]

# issue 939
class A:
    def __bool__(self):
        raise TypeError("Not a bool!")

try:
    if A():
        pass
    raise Exception("should have raised TypeError")
except TypeError as exc:
    assert exc.args[0] == "Not a bool!"

try:
    bool(A())
    raise Exception("should have raised TypeError")
except TypeError as exc:
    assert exc.args[0] == "Not a bool!"

# issue 940
assertRaises(SyntaxError, lambda: exec('a.foo = x += 3', {'a': A(), 'x': 10}))
assertRaises(SyntaxError, lambda: exec('x = a.foo += 3', {'a': A(), 'x': 10}))

# issue 944
src = """def f():
    pass
f():
"""
assertRaises(SyntaxError, exec, src)

# issue 948
try:
    exec("a = +25, b = 25")
    raise Exception("should have raised SyntaxError")
except SyntaxError as exc:
    assert exc.args[0] == "invalid syntax. Maybe you meant '==' or ':=' instead of '='?"

# issue 949
class A(object):

    def __getattr__(self, name):
        return 'A-%s' % name


try:
    A.foo
    raise Exception("should have raised AttributeError")
except AttributeError:
    pass

# issue 951
class A(object):
    pass

a = A()
a.__dict__['_x'] = {1: 2}
a._x[3] = 4
assert len(a._x) == 2

# issue 952
try:
    exec("x += 1, y = 2")
    raise Exception("should have raised SyntaxError")
except SyntaxError as exc:
    assert exc.args[0].startswith("invalid syntax")

# issue 953
adk = 4
def f():
    if False:
        adk = 1
    else:
        print(adk)

assertRaises(UnboundLocalError, f)

# issue 959
try:
    exec("x + x += 10")
    raise Exception("should have raised SyntaxError")
except SyntaxError as exc:
    assert exc.args[0] == "'expression' is an illegal expression for augmented assignment"

# issue 965
assertRaises(SyntaxError, exec, "if:x=2")
assertRaises(SyntaxError, exec, "while:x=2")
assertRaises(SyntaxError, exec, "for x in:x")

# issue 973
try:
    exec("x = 400 - a, y = 400 - b")
    raise Exception("should have raised SyntaxError")
except SyntaxError as exc:
    assert exc.args[0] == "invalid syntax. Maybe you meant '==' or ':=' instead of '='?"

# issue 975
l = [1, 2, 3]
try:
    l[:,:]
    raise Exception("should have raised TypeError")
except TypeError:
    pass

def f():
    global x985
    print(x985)

def g():
    global x985
    x985 = 1

assertRaises(NameError, f)

# issue 1024
assert [x for x in range(10) if x % 2 if x % 3] == [1, 5, 7]

result = []
for x, in [(1,), (2,), (3,)]:
    result.append(x)
assert result == [1, 2, 3]

assert [x(False)
        for x in (lambda x: False if x else True, lambda x: True if x else False)
        if x(False)] == [True]

def test_yield_in_comprehensions(self):
    # Check yield in comprehensions
    def g2(): [x for x in [(yield 1)]]

# issue 1026
assertRaises(SyntaxError, exec, "x += y += 5")

# augmented assignment to a global variable
def f():
    global xaz25
    xaz25 += 1

xaz25 = 8
f()
assert xaz25 == 9

# issue 1048
class Foo:
    bar = 1

foo = Foo()
assertRaises(AttributeError, delattr, foo, 'bar')

class C:

    def __init__(self):
        self._x = None
        self.count = 0

    def getx(self):
        return self._x

    def setx(self, value):
        self._x = value

    def delx(self):
        self.count += 1
        del self._x

    x = property(getx, setx, delx, "I'm the 'x' property.")

c = C()
delattr(c, "x")
assert c.count == 1

# delattr() and the __delattr__ of object and type return None
class D:
    pass

d = D()
d.x = 1
assert delattr(d, "x") is None
d.x = 1
assert object.__delattr__(d, "x") is None
D.y = 1
assert type.__delattr__(D, "y") is None

# setting __defaults__ to functions (issue #1053)

def ftrk(x, y=5):
    return x + y

assert ftrk(1) == 6

ftrk.__defaults__ = (4, 1)
assert ftrk(1) == 2
assert ftrk() == 5
ftrk.__defaults__ = ()

assertRaises(TypeError, ftrk)

ftrk.__defaults__ = (4, 1)
assert ftrk(1) == 2
assert ftrk() == 5
ftrk.__defaults__ = None

assertRaises(TypeError, ftrk)

def g():
    def h(x, y):
        return x + y
    h.__defaults__ = (3,)
    return h

assert g()(1) == 4

class A:
    def ftrk2(self, x):
        return x + 1

a = A()
assert a.ftrk2(2) == 3
A.ftrk2.__defaults__ = (2,)
assert a.ftrk2() == 3, a.ftrk2()

class B:

    def __new__(cls, a):
        obj = object.__new__(cls)
        obj.a = a
        return obj

    def show(self):
        return self.a

b = B(2)
assert b.show() == 2
B.__new__.__defaults__ = (8,)
b2 = B()
assert b2.show() == 8

# issue 1059
import os
try:
    issues_py_dir = os.path.dirname(__file__)
    z_txt_path = os.path.join(issues_py_dir, "z.txt")
except NameError:
    z_txt_path = "z.txt"

with open(z_txt_path, encoding="utf-8") as f:
    t = [line for line in f]
assert len(t) == 3

with open(z_txt_path, encoding="utf-8") as f:
    assert f.readlines() == t

# issue 1063
class A(object):
  pass

y = [1, 2, 3]
x = A()

t = []

for x.foo in y:
    t.append(x.foo)

assert t == y

# issue 1062
assertRaises(SyntaxError, exec, "x[]")
assertRaises(SyntaxError, exec, "x{}")

# issue 1068
class Class():

    def method(self):
        assert "__class__" not in Class.method.__code__.co_varnames
        return __class__.__name__

assert Class().method() == "Class"

def f():
    print(__class__)

assertRaises(NameError, f)

# issue 1085
expected = [
    (0, 10, 1),
    (0, 10, 1),
    (0, 1, 1),
    (0, 1, 1),
    (1, 10, 1),
    (1, 10, 1),
    (1, 1, 1),
    (1, 1, 1)
]

tmp = (None, 1)
for i in range(8):
    target = slice(
        tmp[bool(i & 4)],
        tmp[bool(i & 2)],
        tmp[bool(i & 1)]
    )
    assert target.indices(10) == expected[i]

test_pool = [((85, None, None), 9, (9, 9, 1)),
    ((-32, None, None), 84, (52, 84, 1)),
    ((None, -40, None), 97, (0, 57, 1)),
    ((-89, None, -5), 86, (-1, -1, -5)),
    ((-92, -10, None), 0, (0, 0, 1)),
    ((99, None, None), 22, (22, 22, 1)),
    ((-85, -90, 8), 60, (0, 0, 8)),
    ((76, None, -9), 10, (9, -1, -9)),
    ((None, None, 8), 54, (0, 54, 8)),
    ((None, -86, None), 71, (0, 0, 1)),
    ((None, -83, None), 4, (0, 0, 1)),
    ((-78, None, -7), 27, (-1, -1, -7)),
    ((None, 3, None), 71, (0, 3, 1)),
    ((91, None, 3), 15, (15, 15, 3)),
    ((None, None, 2), 35, (0, 35, 2)),
    ((None, None, None), 46, (0, 46, 1)),
    ((None, 94, None), 64, (0, 64, 1)),
    ((6, None, 2), 57, (6, 57, 2)),
    ((43, None, 9), 70, (43, 70, 9)),
    ((83, None, None), 93, (83, 93, 1)),
    ((None, None, -7), 37, (36, -1, -7)),
    ((None, -27, None), 70, (0, 43, 1)),
    ((None, -22, None), 89, (0, 67, 1)),
    ((-79, -39, 9), 20, (0, 0, 9)),
    ((None, 83, None), 89, (0, 83, 1)),
    ((96, None, None), 8, (8, 8, 1)),
    ((None, -37, None), 35, (0, 0, 1)),
    ((None, -62, -2), 78, (77, 16, -2)),
    ((-31, -37, 3), 9, (0, 0, 3)),
    ((None, None, None), 92, (0, 92, 1)),
    ((35, 54, None), 10, (10, 10, 1)),
    ((-55, None, 7), 55, (0, 55, 7)),
    ((None, None, 7), 97, (0, 97, 7)),
    ((None, 92, None), 70, (0, 70, 1)),
    ((None, -37, None), 57, (0, 20, 1)),
    ((None, None, None), 71, (0, 71, 1)),
    ((-98, -76, -7), 10, (-1, -1, -7)),
    ((-90, 44, None), 66, (0, 44, 1)),
    ((None, None, 2), 16, (0, 16, 2)),
    ((61, -54, None), 35, (35, 0, 1)),
    ((4, -12, None), 36, (4, 24, 1)),
    ((None, 78, -7), 92, (91, 78, -7)),
    ((-48, None, 2), 47, (0, 47, 2)),
    ((-16, 55, None), 8, (0, 8, 1)),
    ((None, None, 1), 6, (0, 6, 1)),
    ((-73, None, None), 67, (0, 67, 1)),
    ((65, None, -1), 30, (29, -1, -1)),
    ((12, None, None), 61, (12, 61, 1)),
    ((33, None, None), 31, (31, 31, 1)),
    ((None, None, -3), 96, (95, -1, -3)),
    ((None, None, None), 15, (0, 15, 1)),
    ((19, -65, 8), 39, (19, 0, 8)),
    ((85, -4, 9), 40, (40, 36, 9)),
    ((-82, None, None), 6, (0, 6, 1)),
    ((29, None, 6), 94, (29, 94, 6)),
    ((None, 14, -2), 63, (62, 14, -2)),
    ((None, 15, 6), 30, (0, 15, 6)),
    ((None, None, None), 22, (0, 22, 1)),
    ((None, None, 1), 88, (0, 88, 1)),
    ((87, -7, None), 47, (47, 40, 1)),
    ((None, -12, 8), 68, (0, 56, 8)),
    ((-70, None, 8), 1, (0, 1, 8)),
    ((-21, None, 1), 24, (3, 24, 1)),
    ((None, None, None), 54, (0, 54, 1)),
    ((None, None, 9), 28, (0, 28, 9)),
    ((31, -25, None), 13, (13, 0, 1)),
    ((16, 33, None), 63, (16, 33, 1)),
    ((None, 86, 3), 58, (0, 58, 3)),
    ((None, -63, -1), 68, (67, 5, -1)),
    ((None, 7, -3), 76, (75, 7, -3)),
    ((92, 24, 7), 76, (76, 24, 7)),
    ((3, 65, None), 78, (3, 65, 1)),
    ((None, None, -9), 45, (44, -1, -9)),
    ((None, 85, None), 21, (0, 21, 1)),
    ((77, None, 1), 33, (33, 33, 1)),
    ((None, None, None), 81, (0, 81, 1)),
    ((-2, 50, 6), 52, (50, 50, 6)),
    ((-39, 6, 2), 89, (50, 6, 2)),
    ((None, -26, None), 15, (0, 0, 1)),
    ((66, None, -1), 98, (66, -1, -1)),
    ((None, None, None), 37, (0, 37, 1)),
    ((3, -48, None), 14, (3, 0, 1)),
    ((None, 84, None), 12, (0, 12, 1)),
    ((79, 87, -2), 72, (71, 71, -2)),
    ((None, -97, -7), 68, (67, -1, -7)),
    ((None, 62, None), 86, (0, 62, 1)),
    ((-54, None, 3), 71, (17, 71, 3)),
    ((77, None, None), 78, (77, 78, 1)),
    ((None, None, -7), 87, (86, -1, -7)),
    ((None, None, None), 59, (0, 59, 1)),
    ((None, -24, None), 15, (0, 0, 1)),
    ((None, None, 7), 72, (0, 72, 7)),
    ((None, None, 2), 79, (0, 79, 2)),
    ((-50, None, None), 4, (0, 4, 1)),
    ((None, -97, -5), 68, (67, -1, -5)),
    ((22, None, None), 67, (22, 67, 1)),
    ((-72, None, -2), 93, (21, -1, -2)),
    ((8, None, -6), 88, (8, -1, -6)),
    ((-53, 31, -6), 0, (-1, -1, -6)),
    ((None, None, None), 0, (0, 0, 1))]

for args, cut, res in test_pool:
    test = slice(*args)
    res_test = test.indices(cut)
    assert res == res_test, \
        '{test}.indices({cut}) should be {res}, not {res_test}'.format(**locals())

# too many positional arguments
def f(a, b, *, x=3):
    print(a, b, x)

assertRaises(TypeError, f, 1, 2, 3)

# issue 1122
class A(Exception):
    pass

class B(object):
    def __getattr__(self, attr):
        raise A()

ok = False

try:
    b = B()
    b.attr
except A:
    ok = True
except:
    pass

assert(ok)

# issue 1125
from typing import Union

row = Union[int, str]

def do() -> None:
  a: row = 4

do()

# issue 1133
try:
    set
except NameError:
    from sets import Set as set

if False:
    set = list

assert set([1, 2]) == {1, 2}

# issue 1209
assertRaises(SyntaxError, exec, "x:+=1")

# issue 1210
assertRaises(SyntaxError, exec, r"\\")
assertRaises(SyntaxError, exec, r"\\\n")
assertRaises(SyntaxError, exec,
    "def f():\n    \\\\")
assertRaises(SyntaxError, exec,
    "def f():\n    \\\\\n")

# issue 1229
class A:

    def __str__(self):
        return "real str"

a = A()
assert str(a) == "real str"

a.__str__ = lambda : "fake str"
assert str(a) == "real str"

# issue 1233
for x1233 in range(0):
    pass

assertRaises(NameError, exec, "x1233")

# issue 1243
assertRaises(SyntaxError, exec,
"""for i in range(1):
    f(), = 0""")

# issue 1247
assertRaises(SyntaxError, exec,
"""def f():
    return x += 1""")

# issue 1248
def f():
    x += 1

# issue 1251
assertRaises(SyntaxError, eval, '\\\n')

# issue 1253
assertRaises(UnboundLocalError, exec,
"""x = 1
def f():
    (((((x))))) += 1
f()
""")

# issue 1254
assertRaises(SyntaxError, exec,
"""def f():
    print('hi')
f(*)""")

assertRaises(SyntaxError, exec,
"""def f():
    print('hi')
f(*, 1)""")

assertRaises(SyntaxError, exec,
"""def f(x, **):
    print('hi')
f(7)""")

assertRaises(SyntaxError, exec,
"""def f(x, *):
    print('hi')
f(7)""")

# issue 1264
class TestDescriptor:
    counter = 0
    def __set_name__(self, owner, name):
        TestDescriptor.counter += 1

class TestObject:
    my_descriptor = TestDescriptor()

assert TestDescriptor.counter == 1

# issue 1273
lambda x, y, *, k=20: x+y+k
lambda *args: args
l6 = lambda x, y, *, k=20: x+y+k
assert l6(3, 4) == 27
assert l6(3, 4, k=1) == 8
assertRaises(TypeError, l6, 1, 2, 3)
l16 = lambda *, b,: b
assertRaises(TypeError, l16, 10)
assert l16(b=2) == 2
assertRaises(TypeError, l16, 5)

l19 = lambda a, *, b,: a + b
assert l19(8, b=10) == 18
assertRaises(TypeError, l19, 5)
l22 = lambda *, b, **kwds,: b
assertRaises(TypeError, l22, 1)
assert l22(b=2) == 2
l24 = lambda a, *, b, **kwds,: (a + b, kwds)
assert l24(1, b=2, c=24) == (3, {'c': 24})

# issue 1276
class A: pass

x = A()
x.a = 1

try:
    exec("(x.a < 2) += 100")
    raise Exception("should have raised SyntaxError")
except SyntaxError as exc:
    assert exc.args[0] == "'comparison' is an illegal expression for augmented assignment"

try:
    exec("(x.a * 2) += 100")
    raise Exception("should have raised SyntaxError")
except SyntaxError as exc:
    assert exc.args[0] == "'expression' is an illegal expression for augmented assignment"

# issue 1278
import textwrap
assert textwrap.wrap('1234 123', width=5) == ['1234', '123']
assert textwrap.wrap('12345 123', width=5) == ['12345', '123']
assert textwrap.wrap('123456 123', width=5, break_long_words=False) == \
    ['123456', '123']

# issue 1286
assertRaises(ZeroDivisionError, tuple, (1/0 for n in range(10)))

def zde1():
    {1 / 0 for n in range(10)}

assertRaises(ZeroDivisionError, zde1)

def zde2():
    sum(1 / 0 for n in range(10))

assertRaises(ZeroDivisionError, zde2)

def zde3():
    [1 / 0 for n in range(10)]

assertRaises(ZeroDivisionError, zde3)

def zde4():
    {n: 1 / 0 for n in range(10)}

assertRaises(ZeroDivisionError, zde4)

try:
    [1/0 for n in range(10)]
    raise AssertionError(f"should have raised ZeroDivisionError")
except ZeroDivisionError:
    pass

try:
    list(1/0 for n in range(10))
    raise AssertionError(f"should have raised ZeroDivisionError")
except ZeroDivisionError:
    pass

try:
    {1/0 for n in range(10)}
    raise AssertionError(f"should have raised ZeroDivisionError")
except ZeroDivisionError:
    pass

try:
    {n: 1/0 for n in range(10)}
    raise AssertionError(f"should have raised ZeroDivisionError")
except ZeroDivisionError:
    pass

assertRaises(NameError, tuple, (d999['missing key'] for n in range(10)))

# continuation lines inside comprehensions

[n for \
    n in range(10)]

# change definition of range
def range(n):
  return 'abc'

t = []
for i in range(10):
  t.append(i)

assert t == ['a', 'b', 'c']

# reset range to builtins
range = __builtins__['range']

assert list(range(3)) == [0, 1, 2]

# issue 1292
assertRaises(SyntaxError, exec, "for in range(1):\n pass")

# issue 1297
assertRaises(SyntaxError, exec, "for i in range = 10")

# ternary
x = 1 if True is not None else 2, 3, 4
assert x == (1, 3, 4)

# issue 1323
try:
    exit()
    raise AssertionError("should have raised SystemExit")
except SystemExit:
    pass

# issue 1331
assert set([*{*['a', 'b', 'a']}]) == {'a', 'b'}
assert [*{'a': 1, 'b': 2}] == ['a', 'b']

# issue 1366
class A(object):
     def __str__(self):
        return "A __str__ output."

class B(A):
    def __str__(self):
        return super().__str__() + " (from B)"

x = A()
assert str(x) == "A __str__ output."
y = B()
assert str(y) == "A __str__ output. (from B)"

# issue 1445
ge = (*((i, i*2) for i in range(3)),)
assert list(ge) == [(0, 0), (1, 2), (2, 4)]
assert [*((i, i*2) for i in range(3))] == [(0, 0), (1, 2), (2, 4)]

def matrix(s, types=None, char='|'):
  ds = ([j.strip() for j in i.split(char)]
    for i in s.strip().splitlines()
      if not i.strip().startswith('#'))

  if not types:
    yield from ds
  elif isinstance(types, (list, tuple)):
    for i in ds:
      yield [k(v or k()) for k, v in zip(types, i)]
  else:
    for i in ds:
      yield [types(v or types()) for v in i]

m = [*matrix('''
#l | r
 1 | 2
 3 | 4
''', (int, int))]
assert m == [[1, 2], [3, 4]]

# issue 1448
class Property:
  def __set_name__(self, owner, name):
    assert owner.__name__ == "Cat"

class Cat:
  name = Property()

  def test(self):
    pass

# issue 1461
def todict(obj):
  # dict
  if isinstance(obj, dict):
    return {k: todict(v) for k, v in obj.items()}
  # slot objects
  elif hasattr(obj, '__slots__'):
    return {k: todict(getattr(obj, k)) for k in obj.__slots__} # brython issue
  # something iterable, like tuples or lists
  elif hasattr(obj, "__iter__") and not isinstance(obj, str):
    return type(obj)(todict(v) for v in obj)
  # simple classes
  elif hasattr(obj, "__dict__"):
    return {k: todict(v) for k, v in obj.__dict__.items()
      if not callable(v) and not k.startswith('_')}
  # finally simple type
  else:
    return obj

class Cat:
  __slots__ = ('name', 'age', 'breed')

  def __init__(self,
      name='', age=0, breed='test'):
    self.name = name
    self.age = age
    self.breed = breed

  def __repr__(self):
    return self.__class__.__name__ + '(' + ', '.join(f'{k}={getattr(self, k, None)!r}'
        for k in self.__slots__) + ')'

assert str(todict(Cat(Cat()))) == \
    "{'name': {'name': '', 'age': 0, 'breed': 'test'}, 'age': 0, 'breed': 'test'}"

# issue 1472
try:
  exec("""
myvar = 1
result.append(myvar)
def main_func():
  nonlocal myvar
  myvar = 3
  result.append(myvar)
  result.append("hello")

main_func()
result.append(myvar)
""")
  raise AssertionError("should have raised SyntaxError")
except SyntaxError as e:
  assert e.args[0] == "no binding for nonlocal 'myvar' found"

result = []
exec("""
def f():
  myvar = 1
  result.append(myvar)
  def main_func():
    nonlocal myvar
    myvar = 3
    result.append(myvar)
    result.append("hello")

  main_func()
  result.append(myvar)
f()
""")
assert result == [1, 3, 'hello', 3]

result = []
exec("""
def f():
  myvar = 1
  result.append(myvar)
  def main_func():
    global myvar
    myvar = 3
    result.append(myvar)
    result.append("hello")

  main_func()
  result.append(myvar)
f()
""")
assert result == [1, 3, 'hello', 1]

result = []
def f():
  exec("""
myvar = 1
result.append(myvar)

def main_func():
  global myvar
  myvar = 3
  result.append(myvar)

main_func()
result.append(myvar)
""")

f()
assert result == [1, 3, 3]

# issue 1496
try:
    exec("not x = 1")
    raise Exception("should have raised SyntaxError")
except SyntaxError as exc:
    assert exc.args[0] == "cannot assign to expression"


# issue 1501
class B:
  pass

b = B()
(a := b).c = 7
assert a.c == 7

try:
    exec("(a := b) = 1")
    raise Exception("should have raised SyntaxError")
except SyntaxError:
    pass

# issue 1509
funs = [(lambda i=i: i) for i in range(3)]

t = []
for f in funs:
  t.append(f())
assert t == [0, 1, 2]

# issue 1515
try:
    range[0, 8]
    raise Exception("should have raised TypeError")
except TypeError as exc:
    assert exc.args[0] == "type 'range' is not subscriptable"

# issue 1529
assertRaises(SyntaxError, exec, "for x in in range(1):\n pass")

# issue 1531
try:
    exec("x =* -1")
    raise Exception("should have raised SyntaxError")
except SyntaxError as exc:
    assert exc.args[0] == "can't use starred expression here"

# issue 1538
def g(x):
    if isinstance(x, int):
        return x
    return [g(y) for y in x]

assert g([1, [3, 4]]) == [1, [3, 4]]

# issue 1562
t = *['a', 'b'],
assert t == ('a', 'b')
s = *"cde",
assert s == ('c', 'd', 'e')

try:
    exec('t = *["a", "b"]')
    raise Exception("should have raised SyntaxError")
except SyntaxError:
    pass

try:
    exec('s = *"abcd"')
    raise Exception("should have raised SyntaxError")
except SyntaxError:
    pass

spam = ['spam']
x = *spam[0],
assert x == ('s', 'p', 'a', 'm')

class Spam:
  def __neg__(self):
    return 'spam'

try:
    exec('x = *-Spam()')
    raise Exception("should have raised SyntaxError")
except SyntaxError:
    pass

x = *-Spam(),
assert x == ('s', 'p', 'a', 'm')

x = 1, *'two'
assert x == (1, 't', 'w', 'o')

y = *b'abc',
assert y == (97, 98, 99)

z = [*'spam']
assert z == ['s', 'p', 'a', 'm']

# issue 1582
assert max([1, 2, 3], key=None) == 3
assert min([1, 2, 3], key=None) == 1

# max and min of a subclass of list or tuple whose __iter__ yields other items
class TensList(list):
    def __iter__(self):
        return (x * 10 for x in list.__iter__(self))

class TensPair(tuple):
    def __iter__(self):
        return (x * 10 for x in tuple.__iter__(self))

for seq in (TensList([1, 2, 3]), TensPair((1, 2, 3))):
    assert max(seq) == 30
    assert min(seq) == 10

# issue 1596
x = 0
y = 0
def f():
    x = 1
    y = 1
    class C:
        assert x == 0 # local to a class, unbound : search at module level
        assert y == 1 # not local, unbound : search in all enclosing scopes
        x = 2
f()

# issue 1608
class Test():
    def __enter__(self):
        return (42, 43)

    def __exit__(self, type, value, traceback):
        pass

with Test() as (a, b):
    assert type(a) == int
    assert b == 43

# issue 1618
assert repr(list[0]) == 'list[0]'

# issue 1621
english = ["one", "two", "three"]
español = ["uno", "dos", "tres"]

zip_iter = zip(english, español)

eng, esp = next(zip_iter)
assert eng == "one"
assert esp == "uno"

rest = []
for eng, esp in zip_iter:
    rest.append([eng, esp])
assert rest == [["two", "dos"], ["three", "tres"]]

# issue 1632
def add_seen_k(k, f=lambda x: 0):
    def inner(z):
        return k
    return inner

a = add_seen_k(3)
assert a(4) == 3

# issue 1638
def fib_gen():
    yield from [0, 1]
    a = fib_gen()
    next(a)
    for x, y in zip(a, fib_gen()):
        yield x + y

fg = fib_gen()
t = [next(fg) for _ in range(7)]
assert t == [0, 1, 1, 2, 3, 5, 8]

# issue 1652
try:
    ()[0]
    raise Exception("should have raised IndexError")
except IndexError as exc:
    assert exc.args[0] == "tuple index out of range"

# issue 1661
class A():
    pass

o = A()
o.x = 1

t = []
def f():
    for o.x in range(5):
        t.append(o.x)

f()
assert t == [0, 1, 2, 3, 4]

class A():
    pass

t = []
def f():
    o = A()
    o.x = 1
    for o.x in range(5):
        t.append(o.x)

f()
assert t == [0, 1, 2, 3, 4]

t = []
def f():
    d = {}
    d['x'] = 1
    for d['x'] in range(5):
        t.append(d['x'])

f()
assert t == [0, 1, 2, 3, 4]

t = []
def f():
    d = [1]
    for d[0] in range(5):
        t.append(d[0])

f()
assert t == [0, 1, 2, 3, 4]

# issue 1664
x = 0
def f():
    global x
    x -= -1
    assert x == 1
f()

# issue 1665
def foo(a, b):
    c = 10
    return foo.__code__.co_varnames

assert foo(1, 2) == ('a', 'b', 'c')

# issue 1671
def f():
    global x1671
try:
    print(x1671)
    raise Exception("should have raised NameError")
except NameError:
    pass

# issue 1685
assertRaises(TypeError, int.__str__)
assertRaises(TypeError, int.__str__, 1, 2)

assert int.__str__('a') == "'a'"
assert int.__str__(int) == "<class 'int'>"

assertRaises(TypeError, int.__repr__, 'x')
assert int.__repr__(7) == '7'

assertRaises(TypeError, float.__str__)
assertRaises(TypeError, float.__str__, 1.1, 2.2)

assert float.__str__('a') == "'a'"
assert float.__str__(int) == "<class 'int'>"

assertRaises(TypeError, float.__repr__, 'x')
assertRaises(TypeError, float.__repr__, 7)
assert float.__repr__(7.6) == '7.6'

# issue 1688
def f(a1688):
    pass

try:
    for a1688 in a1688.b:
        pass
    raise Exception("should have raised NameError")
except NameError:
    pass

# issue 1699
assertRaises(IndentationError, exec, 'def f():')

# issue 1703
def get_foobar():
    global foobar
    return foobar

global foobar
foobar = 'foobar'

assert get_foobar() == "foobar"

# issue 1723
try:
    type()
    raise Exception('should have raised TypeError')
except TypeError:
    pass

# issue 1729
assertRaises(SyntaxError, exec,
'''for i in range(0):
    if True:
        f() += 1''')

# issue 1767
assertRaises(TypeError, chr, '')
assertRaises(TypeError, chr, 'a')

# issue 1814
er = IndexError('hello')
assert str(er) == 'hello'
assert repr(er) == "IndexError('hello')"
er = IndexError()
assert str(er) == ''
assert repr(er) == 'IndexError()'

# issue 1812
assertRaises(ValueError, exec,
    "list(zip(range(3), ['fee', 'fi', 'fo', 'fum'], strict=True))")
assertRaises(ValueError, exec,
    "list(zip(range(5), ['fee', 'fi', 'fo', 'fum'], strict=True))")

# issue 1816
assertRaises(SyntaxError, exec, '@x = 123')

# issue 1821
class MyRepr:
    def __init__(self):
        self.__repr__ = lambda: "obj"
    def __repr__(self):
        return "class"
my_repr = MyRepr()
assert str(my_repr.__repr__()) == 'obj'
assert str(my_repr) == 'class'
assert str(MyRepr.__repr__(my_repr)) == 'class'
assert str(MyRepr().__repr__()) == 'obj'

# issue 1826
assertRaises(SyntaxError, exec, """x, if y > 4:
    pass""")
assertRaises(SyntaxError, exec, """async def f():
    await x = 1""")

# issue 1827
class Vector2:

    def __init__(self, a, b):
        self.x, self.y = a, b

    def clone(self):
        return Vector2(self.x, self.y)

    def __imul__(self, k):
        res = self.clone()
        res.x *= k
        res.y *= k
        return res

vector = Vector2(1.5, 3.7)

vector *= 25.7

assert (vector.x, vector.y) == (38.55, 95.09)

# issue 1830
def foo(constructor: bool):
    assert constructor is True

foo(constructor=True)

# issue 1854
assert 0 != int

# issue 1857
lines = ["789/",
         "456*",
         "123-",
         "0.=+"]

((x for x in line) for line in lines)

# issue 1860
try:
    try:
        raise ValueError("inner")
    except Exception as e:
        raise ValueError("outer") from e
except Exception as e:
    assert repr(e.__context__) == "ValueError('inner')"

# issue 1875
assertRaises(SyntaxError, exec, "(a, b = b, a)")

# issue 1886
try:
    exec("[i := i for i in range(5)]")
except SyntaxError as exc:
    assert "cannot rebind" in exc.args[0]

# issue 1895
s = [1, 2, 3]

try:
    [x1895 for s[0] in s]
    raise Exception('should have raised NameError')
except NameError:
    pass

# issue 1905
assert [1 for a in [2 for (a, b) in [(3, 4)]]] == [1]
assert [1 for a in [2 for a, b in [(3, 4)]]] == [1]

# issue 1927
alist = [1, 2, 3, 4]

def length(alist):
    match alist:
        case []: return 0
        case [x, *xs]: return 1 + length(xs)

assert length(alist) == 4

# issue 1940
state:str = ""

# issue 1953
from typing import Callable, List, Tuple, Union
Callable[[int], tuple[int, int]]
Callable[[int], Tuple[int, int]]
Callable[[int], list[int]]
Callable[[int], List[int]]
Callable[[int], int | str]

# __future__ not at module level
assert_raises(SyntaxError,
    exec,
    """def f():\n from __future__ import WWW""",
    msg='from __future__ imports must occur at the beginning of the file')

# issue 1979
try:
    exec('x =')
except SyntaxError as e:
    assert e.args == ('invalid syntax', ('<string>', 1, 4, 'x =\n', 1, 5))

# issue 1980
try:
    exec("x= ")
except SyntaxError as exc:
    assert exc.args == ('invalid syntax', ('<string>', 1, 4, 'x= \n', 1, 5))

# issue 2015
assert_raises(SyntaxError, exec, "f(x=not)")

# not covered in test_patma
class A:

  class B:
    def __init__(self, x):
      pass

x = A.B(1)

ok = False
match x:
    case A.B():
        ok = True

assert ok

# invalid context manager
test = """x = 'abc'
with x as y:
  pass"""

assert_raises(TypeError, exec, test,
  msg="'str' object does not support the context manager protocol (missed __exit__ method)")

# issue 2030
def f():
  return 5

def tracefn(frame, event, arg):
  assert frame.f_back is not None

def main():
  sys.settrace(tracefn)
  f()
  sys.settrace(None)

main()


# issue 2077
assert_raises(SyntaxError, exec, "f(🠞)",
    msg="invalid character '🠞' (U+1F81E)")

# issue 2093
assert_raises(SyntaxError, exec, "x ~= 1")

# issue 2106
import enum

class MyEnum(enum.Enum):
    ONE = enum.auto()


assert MyEnum.ONE.value == 1
assert type(MyEnum.ONE.value) is int

# issue 2108
try:
    exec('f(1 + *x)')
except SyntaxError as e:
    assert e.args[1][3].strip() == 'f(1 + *x)'

# issue 2198
a = 1 + 1, 2 + 2
assert a == (2, 4)

x = -1, 1
assert x[0] == -1

# issue 2209
assert_raises(SyntaxError, exec, "def f():\n  await x")
assert_raises(SyntaxError, exec, "await x")

# issue 2217
assert_raises(SyntaxError, exec, 'type(lambda))')

# issue 2232
assert_raises(SyntaxError, exec, 'if x is not in y: pass')

# issue 2258
import pathlib
import os

module_path = "/py/elephas/test_mdl.py"
path = pathlib.Path(module_path)

assert os.fspath(path) in (r'/py/elephas/test_mdl.py',
    r'\py\elephas\test_mdl.py')

path = path.with_suffix('')
stem = path.stem
assert stem == 'test_mdl'

assert str(pathlib.Path('.')) == '.'

pathlib.Path.cwd()

# issue 2303
assert_raises(SyntaxError, exec, "x:1,")

# issue 2304
assert_raises(SyntaxError, exec, "if True:\n not")

# Dictionary containing just a dictionary unpacking
assert {**{1:2}} == {1:2}

# Tuple containing just a tuple unpacking
assert (*(1,2),) == (1,2)

# Lambda function in a with statement
assert_raises(TypeError, exec, '''
with (lambda: None):
    pass
''')

# issue 2356
postponed = """
from __future__ import annotations

if False:
  Fraction = True

def isNum(x: Fraction) -> Fraction:
   pass

annotations = isNum.__annotations__
"""

ns = {}
exec(postponed, ns)
ann = ns['annotations']
assert ann == {'x': 'Fraction', 'return': 'Fraction'}, ann

not_postponed = """
if False:
  Fraction = True

def isNum(x: Fraction) -> Fraction:
   pass

print(isNum.__annotations__)
"""
assert_raises(NameError, exec, not_postponed, {},
    msg="name 'Fraction' is not defined")

# issue 2374
a = 0
b = [0, 1]
c = [0, 1]

assert a in b == c # same as (a in b) and (b == c)

# issue 2386
import html

# issue 2406
class A:
  __name__ = 'coucou'

class B:
  pass

class C(A):
  pass

assert A.__name__ == 'A'
assert A.__dict__['__name__'] == 'coucou'
assert A().__name__ == 'coucou'

assert B.__name__ == 'B'
assert not '__name__' in B.__dict__
assert not '__name__' in B().__dict__

assert A.__name__ == 'A'
assert A.__dict__['__name__'] == 'coucou'
assert A().__name__ == 'coucou'

assert C.__name__ == 'C'
assert not '__name__' in C.__dict__
assert not '__name__' in C().__dict__

assert not hasattr(range(3), '__name__')

# issue 2493
import http

# issue 2494
def f():
  record = "A"
  def g():
    record_list = ["B"]
    response = [ record for record in record_list ]
    return response
  return g()

assert f() == ['B']

# issue 2534
def f(name, module):
    source = sys.modules[module].__dict__
    members = [
            (name, value)
            for name, value in source.items()
            ]
    assert name == 'abc'

f('abc', __name__)

# issue 2539
if __BRYTHON__:
    assert_raises(NotImplementedError, os.open)

# issue 2551
import configparser
p = configparser.ConfigParser()
p.read("test_config.ini")

# issue 2590
t = []

class Test:

  def __getattr__(self, methodName):
    t.append(f"'{methodName}' called !")
    return lambda: True

if Test():
    pass

assert not t

# issue 2594
assert_raises(OSError, os.stat, 'coucou')
assert not os.path.exists('coucou')


# issue 2615
import datetime
assert datetime.time(0).strftime('%I') == '12'

# issue 2628
foo = "bar"
assert f"{foo=}" == "foo='bar'"

# issue 2646
from unittest.mock import MagicMock

class EmailChannel:
    def send(self):
        return "foo"

MagicMock(spec=EmailChannel)

# issue 2652 - descriptor __delete__ not called
class DeleteDescriptor2652:
    def __delete__(self, instance):
        raise AttributeError("deletion not allowed")

class Config2652:
    port = DeleteDescriptor2652()
    def __init__(self, port):
        self.__dict__["port"] = port

config2652 = Config2652(8080)
try:
    del config2652.port
    raise AssertionError("should have raised AttributeError")
except AttributeError as e:
    assert "deletion not allowed" in str(e)

# issue 2650 - WeakKeyDictionary.setdefault() raises JavascriptError
import weakref

class Foo2650:
    pass

foo2650 = Foo2650()
tags2650 = weakref.WeakKeyDictionary()
tags2650.setdefault(foo2650, 1)
assert tags2650[foo2650] == 1

# issue 2683
def f2683():
  pass

assert f2683.__annotate__ is None
assert f2683.__annotations__ == {}

# PR 2731
open(pathlib.Path('index.html'))

# PR 2735
y2735 = 0

def f2735(x):
  assert 'x' in locals()
  locals()['y'] = 99
  assert 'y' not in locals()
  eval('y2735') # no error
  assert_raises(NameError, eval, 'y2735')

f2735(0)

# PR 2912 : issubclass / super() with a custom metaclass and indirect subclass
class Meta2912(type):
    pass

class A2912(metaclass=Meta2912):
    pass

class B2912(A2912):
    pass

class C2912(B2912):
    pass

assert issubclass(C2912, A2912)
assert issubclass(C2912, B2912)

class D2912(A2912):
    def __new__(cls, *args):
        obj = super().__new__(cls)
        obj.tag = "ok"
        return obj

class E2912(D2912):
    pass

assert E2912().tag == "ok"

# PR 2912 : unary dunders defined as zero-argument staticmethods
class Unary2912:
    @staticmethod
    def __neg__():
        return "neg"

    @staticmethod
    def __pos__():
        return "pos"

    @staticmethod
    def __invert__():
        return "invert"

    @staticmethod
    def __abs__():
        return "abs"

u2912 = Unary2912()
assert -u2912 == "neg"
assert +u2912 == "pos"
assert ~u2912 == "invert"
assert abs(u2912) == "abs"
assert_raises(TypeError, lambda: -object())
assert_raises(TypeError, abs, object())

# PR 2912 : functions defined by exec() with distinct globals and locals
# see the globals dict
g2912 = {"VALUE": 42, "__name__": "mod2912"}
l2912 = {}
exec("def f2912():\n    return VALUE", g2912, l2912)
assert "f2912" in l2912
assert l2912["f2912"]() == 42

# PR 2912 : iteration of a dict subclass whose first base is a plain class
class PlainBase2912:
    pass

class DictSub2912(PlainBase2912, dict):
    pass

d2912 = DictSub2912(a=1, b=2)
assert sorted(iter(d2912)) == ["a", "b"]
assert sorted(list(d2912)) == ["a", "b"]
assert max(d2912) == "b"

# PR 2912 : sequence-protocol iteration only needs __getitem__ + IndexError
class Seq2912:
    def __getitem__(self, i):
        if i > 2:
            raise IndexError(i)
        return i * 10

assert list(Seq2912()) == [0, 10, 20]

# PR 2912 : dict() from a sequence of Python pair objects
class Pair2912:
    def __init__(self, a, b):
        self.pair = (a, b)

    def __len__(self):
        return 2

    def __getitem__(self, i):
        return self.pair[i]

assert dict([Pair2912("x", 1), Pair2912("y", 2)]) == {"x": 1, "y": 2}

# PR 2912 : hash of tuples / frozensets containing large ints
# (hash(2 ** 60) is above Number.MAX_SAFE_INTEGER)
assert isinstance(hash((2 ** 60, "x")), int)
assert isinstance(hash(frozenset([2 ** 60, "x"])), int)
assert hash((2 ** 60,)) == hash((2 ** 60,))
dbig2912 = {(2 ** 60, "x"): 1}
assert dbig2912[(2 ** 60, "x")] == 1

# PR 2912 : math.lcm
import math
assert math.lcm(6, 4) == 12
assert math.lcm() == 1
assert math.lcm(5) == 5
assert math.lcm(0, 3) == 0

# PR 2912 : array.array negative indices
from array import array
arr2912 = array("l", [1, 2, 3])
assert arr2912[-1] == 3
arr2912[-1] = 5
assert arr2912[-1] == 5
assert_raises(IndexError, lambda: arr2912[-4])

# PR 2912 : cmath and ctypes are importable
import cmath
assert cmath.sqrt(-1) == 1j
import ctypes
assert ctypes.sizeof(ctypes.c_long) in (4, 8)

# PR 2912 : property() with only keyword arguments
prop2912 = property(fset=lambda self, value: None)
assert prop2912.fget is None
assert prop2912.fset is not None

class WithProp2912:
    def __init__(self):
        self._x = 0

    def _set_x(self, value):
        self._x = value

    x = property(fset=_set_x)

wp2912 = WithProp2912()
wp2912.x = 5
assert wp2912._x == 5
assert_raises(AttributeError, lambda: wp2912.x)

# issue 2934 - collections.deque() with keyword arguments
from collections import deque as deque_2934

d_2934 = deque_2934(maxlen=3)
assert d_2934.maxlen == 3
assert list(d_2934) == []
d_2934.extend([1, 2, 3, 4])
assert list(d_2934) == [2, 3, 4]

assert list(deque_2934([1, 2], maxlen=1)) == [2]
assert list(deque_2934(iterable=[1, 2])) == [1, 2]
assert deque_2934().maxlen is None
assert_raises(ValueError, deque_2934, [], -1)

# a method that takes no arguments refuses them, in the name of its type
for obj, name in [([], 'clear'), ({}, 'keys'), ('a', 'casefold'),
                  (bytearray(), 'clear'), (1, 'bit_length'),
                  (frozenset(), 'copy'), (iter([]), '__length_hint__')]:
    qualname = f'{type(obj).__name__}.{name}'
    method = getattr(obj, name)
    assert_raises(TypeError, method, 1,
        msg=f'{qualname}() takes no arguments (1 given)')
    assert_raises(TypeError, method, x=1,
        msg=f'{qualname}() takes no keyword arguments')
    assert_raises(TypeError, getattr(type(obj), name), obj, 1, 2,
        msg=f'{qualname}() takes no arguments (2 given)')
    method(**{})

class List_noargs(list):
    pass

assert_raises(TypeError, lambda: List_noargs().copy(1),
    msg='list.copy() takes no arguments (1 given)')

# __getitem__ is bound like any special method
class StaticItem:
    @staticmethod
    def __getitem__(index):
        return [1, 2][index]
    def __len__(self):
        return 2
    def keys(self):
        return [0]

class ClassItem:
    @classmethod
    def __getitem__(cls, index):
        return [cls, 1][index]

class StaticMap:
    @staticmethod
    def __getitem__(key):
        return key * 2
    def keys(self):
        return ["a"]

class Calls:
    def __call__(self, *args):
        return len(args)

class NotDescriptors:
    __getitem__ = Calls()
    __neg__ = abs

def kwargs(**kw):
    return kw

assert StaticItem()[1] == 2 and list(StaticItem()) == [1, 2]
assert list(reversed(StaticItem())) == [2, 1]
assert dict(StaticItem()) == {0: 1}
assert ClassItem()[0] is ClassItem
assert kwargs(**StaticMap()) == {"a": "aa"}
assert NotDescriptors()[0] == 1
assert_raises(TypeError, lambda: -NotDescriptors())

# the frame of a generator expression: .0 is the iterator, and its free
# variables are in locals()
def genexpr_frame():
    y = 1
    return list({k: type(v).__name__ for k, v in locals().items()}
                for _ in range(1) if y)

assert genexpr_frame() == [{'.0': 'range_iterator', '_': 'int', 'y': 'int'}]

# super() in a function nested in a method, and __class__ in locals()
class Base_class_cell:
    def greet(self):
        return "base"

class Class_cell(Base_class_cell):
    def plain(self):
        return sorted(locals())

    def uses_super(self):
        super()
        return sorted(locals())

    def nested(self):
        def inner(obj):
            return super().greet(), sorted(locals())
        return inner(self), sorted(locals())

    def in_lambda(self):
        return (lambda obj: super().greet())(self)

assert Class_cell().plain() == ['self']
assert Class_cell().uses_super() == ['__class__', 'self']
assert Class_cell().nested() == (('base', ['__class__', 'obj']),
                                 ['__class__', 'inner', 'self'])
assert Class_cell().in_lambda() == 'base'

class Class_cell_order(Base_class_cell):
    def m(self):
        def inner(obj):
            x = 1
            super()
            return list(locals())
        return inner(self), list(locals())

assert Class_cell_order().m() == (['obj', 'x', '__class__'],
                                  ['self', 'inner', '__class__'])

def super_outside_class(x):
    return super()

assert_raises(RuntimeError, super_outside_class, 1,
    msg="super(): __class__ cell not found")

# super(type, obj) where obj is an instance of a list or tuple subclass
class List_super(list):
    def __init__(self, items):
        super(List_super, self).__init__(items)

assert list(List_super([1, 2])) == [1, 2]
assert super(List_super, List_super([3])).copy() == [3]

class Tuple_super(tuple):
    pass

assert super(Tuple_super, Tuple_super((1,))).count(1) == 1

# an unbound method called with no argument
try:
    list.clear()
    raise AssertionError("should have raised TypeError")
except TypeError as exc:
    assert exc.args[0] == "unbound method list.clear() needs an argument"
# a keyword named like the receiver of a builtin is the caller's keyword
assert "{self}".format(self=1) == "1"
assert "{0}-{self}".format(1, self=2) == "1-2"
assert dict({}, self=1) == {"self": 1}
d_self = {}
d_self.update(self=1)
assert d_self == {"self": 1}

class Meta_cls_keyword(type):
    pass

class With_cls_keyword(metaclass=Meta_cls_keyword):
    def __init__(self, cls=None):
        self.seen = cls

assert With_cls_keyword(cls=1).seen == 1
# list.sort takes keyword arguments only, and its signature says so
assert_raises(TypeError, [].sort, 1,
    msg='sort() takes no positional arguments')
sorted_keyword = ['bb', 'a']
sorted_keyword.sort(key=len, reverse=True)
assert sorted_keyword == ['bb', 'a']
assert list.sort.__text_signature__ == '($self, /, *, key=None, reverse=False)'
assert [].sort.__text_signature__ == list.sort.__text_signature__
# a quote in the file name does not break the code generated for it
namespace_quote = {}
exec(compile("result = list(x for x in 'ab')", "O'Brien.py", "exec"),
    namespace_quote)
assert namespace_quote['result'] == ['a', 'b']

# issue 2640: `ulp(float_info.max)`
import math as _math_2640
import sys as _sys_2640
assert _math_2640.ulp(_sys_2640.float_info.max) == 1.99584030953472e+292
assert _math_2640.ulp(-_sys_2640.float_info.max) == 1.99584030953472e+292

# issue 2662
# In a class body, a name that the body binds is searched in the class
# namespace, then in globals and in builtins
class Base_2662:
    attr = 1

counter_2662 = 0

class Names_2662:
    class Base_2662(Base_2662):
        # the class is not bound yet in its own body
        copy = Base_2662.attr

    class Meta_2662(type, metaclass=type):
        pass

    def list(self, factory=list):
        return factory('ab')

    @property
    def property(self):
        return 'property'

    try:
        1 / 0
        len = None
    except ZeroDivisionError:
        size = len('abc')

    seen = []
    for i in range(3):
        seen.append(counter_2662)
        counter_2662 += 10

    __private = 1
    __private += 1

    str = 'local'
    del str
    text = str(5)

names_2662 = Names_2662()
assert Names_2662.Base_2662.__mro__[1] is Base_2662
assert Names_2662.Base_2662.copy == 1
assert names_2662.list() == ['a', 'b']
assert names_2662.property == 'property'
assert names_2662.size == 3
assert names_2662.seen == [0, 10, 20]
assert names_2662.counter_2662 == 30
assert counter_2662 == 0
assert Names_2662._Names_2662__private == 2
assert names_2662.text == '5'

# the names of an enclosing function are not searched...
source_2662 = '''
name = 'global'

def f():
    name = 'local'
    class A:
        if False:
            name = 'class'
        result = name
    return A.result

result = f()
'''
ns_2662 = {}
exec(source_2662, ns_2662)
assert ns_2662['result'] == 'global'

# ...except for a class that has the name of one of its bases
def f_2662():
    class A:
        attr = 2
    class A(A):
        copy = A.attr
    return A.copy

assert f_2662() == 2

# same thing if the class namespace is not a dict
import enum

class Enum_2662(enum.Enum):
    if False:
        len = None
    ONE = len('a')

assert Enum_2662.ONE.value == 1

for source in ['class A:\n    class B(B): pass',
               'class A:\n    B += 1',
               'class A:\n    B = 1\n    del B\n    B',
               'class B:\n    B']:
    assert_raises(NameError, exec, source, {}, msg="name 'B' is not defined")

assert_raises(NameError, exec, 'def f():\n    class B: B\nf()', {})

# issue 2216 : Problems with importlib.reload
if __BRYTHON__:
    import importlib
    import sys

    # put modules in the Virtual File System, like brython_stdlib.js does
    saved = {attr: getattr(__BRYTHON__, attr, None)
        for attr in ['use_VFS', 'stdlib_module_names', 'idb_name']}
    src = "info = ['x']\ndef get_info():\n    return info\n"
    modules = {
        'mod_2216': ['.py', src, []],
        'pkg_2216': ['.py', src, [], True],
        'pkg_2216.sub': ['.py', src, []]
    }
    __BRYTHON__.update_VFS(modules)
    __BRYTHON__.use_VFS = True
    __BRYTHON__.idb_name = None # don't store them in the indexedDB cache
    sys.meta_path.insert(0, __BRYTHON__.finders.VFS)
    try:
        import mod_2216
        import pkg_2216.sub

        pkg_info = pkg_2216.info
        for module in [mod_2216, pkg_2216.sub]:
            get_info = module.get_info
            module.added = 1
            for _ in range(2):
                module.info.append('y')
                assert importlib.reload(module) is module
                assert sys.modules[module.__name__] is module
                assert module.info == get_info() == ['x']
                # names that the module doesn't define are kept
                assert module.added == 1
        assert pkg_2216.sub is sys.modules['pkg_2216.sub']
        # reloading a submodule doesn't change the package
        sub, pkg_2216.sub = pkg_2216.sub, None
        importlib.reload(sub)
        assert pkg_2216.sub is None
        assert sys.modules['pkg_2216'] is pkg_2216
        assert pkg_2216.info is pkg_info
    finally:
        sys.meta_path.pop(0)
        for attr, value in saved.items():
            setattr(__BRYTHON__, attr, value)
        for name in modules:
            sys.modules.pop(name, None)
            delattr(__BRYTHON__.VFS, name)
            delattr(__BRYTHON__.precompiled, name)

# ==========================================
# Finally, report that all tests have passed
# ==========================================
print('passed all tests')

