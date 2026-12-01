from tester import assert_raises

class baz:

    A = 8


class bar(baz):

    x = 0

    def test(self):
        return 'test in bar'

    def test1(self, x):
        return x * 'test1'


class truc:

    machin = 99


class foo(bar,truc):

    def test(self):
        return 'test in foo'

    def test2(self):
        return 'test2'


obj = foo()
#assert str(bar.test)=="<function bar.test>"
assert obj.A == 8
assert obj.x == 0
assert obj.test() == 'test in foo'
assert obj.test1(2) == 'test1test1'
assert obj.test2() == 'test2'

assert obj.machin == 99

class stack(list):

    def dup(self):
        if len(self):
            self.append(self[-1])


x = stack([1, 7])
assert str(x) == '[1, 7]'
x.dup()
assert str(x) == '[1, 7, 7]'

class foo(list):
    pass


class bar(foo):
    pass


assert str(bar()) == '[]'

# subclass method of native JS object (issue #75)
class myint(int):

    def __add__(self, x):
        raise NotImplementedError


x = myint(42)
assert x == 42
assert x - 8 == 34 # instance supports method __sub__
try:
    print(x + 10)
    raise ValueError('__add__ should raise NotImplementedError')
except NotImplementedError:
    pass

# __call__

class StaticCall():

    def __init__(self):
        self.from_init = 88

    def __call__(self, *args, **kwargs):
        return 99


assert StaticCall().from_init == 88
assert StaticCall()() == 99

# property and object descriptors
class myclass:

    def __init__(self):
        self.a = 2

    @property
    def getx(self):
        return self.a + 5


assert myclass().getx == 7

@property
def gety(self):
    print(self.a)
    return self.a + 9

x.gety = gety

assert x.gety is gety

# bug 61
class A:

    def __getattr__(self, x):
        return 2


assert A().y == 2

# hasattr() answers False for an AttributeError only
class Failing:
    @property
    def x(self):
        raise RuntimeError

assert_raises(RuntimeError, hasattr, Failing(), 'x')
assert_raises(TypeError, hasattr, Failing(), 1)
assert not hasattr(Failing(), 'y')

# Setting and deleting attributes in a class are reflected
# in the classes instances
class foo():pass
a = foo()
foo.x = 9
assert 'x' in dir(foo)
assert a.x == 9

del foo.x
try:
    a.x
    raise Exception("should have raised AttributeError")
except AttributeError:
    pass

class myclass:
    pass


class myclass1(myclass):
    pass


a = myclass()
assert a.__doc__ == None

b = myclass1()
assert b.__doc__ == None

# classmethod
def g(obj, x):
  assert type(obj) is A
  return A(x)

class A:

    def __init__(self, arg):
        self.arg = arg

    @classmethod
    def foo(cls, x):
        return cls(x)

    bar = g

assert A(5).foo(88).arg == 88
assert A(6).bar(89).arg == 89

assert A(5).foo.__self__ is A

import re
_IS_BLANK_OR_COMMENT = re.compile(r'^[ ]*(#.*)?$').match

class B:

  def f(self):
    return 'f'

class A:
    f = B().f
    g = _IS_BLANK_OR_COMMENT
    def h(self):
      pass
    @classmethod
    def m(cls):
      pass

assert A.m.__self__ is A
assert A().f() == 'f'
assert A().g('# comment')

# If a rich-comparison method returns NotImplemented
# we should retry with the reflected operator of the other object.
# If that returns NotImplemented too, we should return False.
class EqualityTester:

    count = 0

    def __eq__(self, other):
        EqualityTester.count += 1
        return NotImplemented


class ReflectedSuccess:

    count = 0

    def __eq__(self, other):
        if isinstance(other, EqualityTester):
            return True
        elif isinstance(other, ReflectedSuccess):
            ReflectedSuccess.count += 1
            if self.count > 1:
                return True
            else:
                return NotImplemented


a, b = EqualityTester(), EqualityTester()
c = ReflectedSuccess()
assert not (a == b)                 # Both objects return Notimplemented => result should be False
assert EqualityTester.count == 2    # The previous line should call the __eq__ method on both objects
assert (c == c)                     # The second call to __eq__ should succeed
assert ReflectedSuccess.count == 2
assert (a == c)
assert (c == a)

# two values of one builtin type compare by the type's own comparison, a
# subclass by its own __eq__
class Always(str):
    def __eq__(self, other):
        return True
    __hash__ = str.__hash__

assert "a" != "b" and (1, "a") == (1, "a") and [1] < [2] and "é" > "e"
assert Always("a") == "b" and Always("a") == Always("b")
assert (EqualityTester(),) != (EqualityTester(),)

class Tester:

    def __init__(self, name):
        self.name = name

    def __eq__(self, other):
        return NotImplemented

    def __ne__(self, other):
        return NotImplemented

    def __le__(self, other):
        return NotImplemented

    def __ge__(self, other):
        return NotImplemented


assert not (Tester('a') == Tester('b'))
assert Tester('a') != Tester('b')

try:
    Tester('x') >= Tester('y')
    raise Exception("should have raised TypeError")
except TypeError:
    pass

# singleton
class Singleton(type):

    _instances = {}

    def __call__(cls, *args, **kwargs):
        if cls not in cls._instances:
            cls._instances[cls] = super(Singleton, cls).__call__(*args, **kwargs)
        return cls._instances[cls]


class A(metaclass=Singleton):

    def __init__(self):
        self.t = []


A().t.append(1)
assert A().t == [1]

# reset __init__
class A:
    pass


def init(self, x):
    self.x = x

A.__init__ = init
a = A(5)
assert a.x == 5

# string representation
class A:

    def f(self, y):
        return y

    @classmethod
    def f_cl(cls, x):
        return x


a = A()
assert str(A.f).startswith("<function A.f")
assert str(type(A.f)) == "<class 'function'>", str(type(A.f))
assert str(a.f).startswith("<bound method A.f of"), str(a.f)
assert str(type(a.f)) == "<class 'method'>"
assert str(a.f.__func__).startswith("<function A.f")

assert a.f.__func__ == A.f
assert A.f_cl == a.f_cl

assert A.f_cl(3) == 3
assert a.f_cl(8) == 8

# A subclass inherits its parent metaclass
class Meta(type):
    pass


class A(metaclass=Meta):
    pass


class B(A):
    pass


assert type(B) == Meta

# name mangling
class TestMangling:

    def test(self):
        try:
            raise Exception(10)
        except Exception as __e:
            assert __e == __e


t = TestMangling()
t.test()

# call __instancecheck__ for isinstance()
class Enumeration(type):

    def __instancecheck__(self, other):
        return True


class EnumInt(int, metaclass=Enumeration):
    pass


assert isinstance('foo', EnumInt)

# isinstance() of a class whose metaclass is type itself, true and false, and
# of a subclass whose metaclass still checks for itself
class Plain:
    pass

class EnumStr(EnumInt):
    pass

assert isinstance(Plain(), Plain) and not isinstance('foo', Plain)
assert isinstance(Plain(), EnumStr)

# isinstance() reads the __class__ an object reports, as a proxy does
class Proxy:
    @property
    def __class__(self):
        return int

assert isinstance(Proxy(), int) and isinstance(Proxy(), Proxy)
assert not isinstance(Proxy(), str)

# the builtin types read the type of an object, not the __class__ it reports
class Reported:
    def __init__(self, target):
        self.target = target

    @property
    def __class__(self):
        return type(self.target)

    def __eq__(self, other):
        return self.target == other

for target in ([1], (1,), {1}, frozenset({1})):
    assert target == Reported(target)
    assert not target != Reported(target)
for target in ([1], (1,), {1}):
    try:
        target + Reported(target) if type(target) is not set else target | Reported(target)
        raise AssertionError('should have raised TypeError')
    except TypeError:
        pass

# metaclass with multiple inheritance
class Meta(type):
    pass


class A(metaclass=Meta):
    pass


class B(str, A):
    pass


assert B.__class__ == Meta

class C:
    pass


class D(A, C):
    pass


assert D.__class__ == Meta

class Meta1(type):
    pass


class Meta2(type):
    pass


class A1(metaclass=Meta1):
    pass


class A2(metaclass=Meta2):
    pass


try:
    class B(A1, A2):
        pass
    raise Exception("should have raised TypeError")
except TypeError:
    pass

class Meta3(Meta1):
    pass


class A3(metaclass=Meta3):
    pass


class C(A3, A1):
    pass


assert C.__class__ == Meta3


# setting __class__
class A:pass
class B:
    x = 1

a = A()
assert not hasattr(a, 'x')
a.__class__ = B
assert a.x == 1

# issue 118
class A:

    def toString(self):
        return "whatever"

assert A().toString() == "whatever"

# issue 126
class MyType(type):

    def __getattr__(cls, attr):
        return "whatever"

class MyParent(metaclass=MyType):
    pass

class MyClass(MyParent):
    pass

assert MyClass.spam == "whatever"
assert MyParent.spam == "whatever"

# issue 154
class MyMetaClass(type):

    def __str__(cls):
        return "Hello"

class MyClass(metaclass=MyMetaClass):
    pass

assert str(MyClass) == "Hello"

# issue 155
class MyMetaClass(type):
    pass

class MyClass(metaclass=MyMetaClass):
    pass

MyOtherClass = MyMetaClass("DirectlyCreatedClass", (), {})

assert isinstance(MyClass, MyMetaClass), type(MyClass)
assert isinstance(MyOtherClass, MyMetaClass), type(MyOtherClass)

# issue 905
class A:
    prop: str


class B(A):
    pass


assert B.__annotations__ == {}

# issue 922
class A:

    __slots__ = ['_r']
    x = 0

    def __getattr__(self, name):
        A.x = "getattr"

    def __setattr__(self, name, value):
        A.x = "setattr"


a = A()
a.b
assert A.x == "getattr"
a.b = 9
assert A.x == "setattr"

# issue 1012
class test:

    nb_set = 0

    def __init__(self):
        self.x = 1

    @property
    def x(self):
        return 'a'

    @x.setter
    def x(self, val):
        test.nb_set += 1


t = test()
assert t.x == "a"
assert test.nb_set == 1, test.nb_set

# issue 1083
class Gentleman(object):
  def introduce_self(self):
    return "Hello, my name is %s" % self.name

class Base(object):pass
class Person(Base):
  def __init__(self, name):
    self.name = name

p = Person("John")
Person.__bases__=(Gentleman,object,)
assert p.introduce_self() == "Hello, my name is John"

q = Person("Pete")
assert q.introduce_self() == "Hello, my name is Pete"

# a class inherits 2 classes with different metaclasses
class BasicMeta(type):
    pass

class ManagedProperties(BasicMeta):
    pass

def with_metaclass(meta, *bases):
    class metaclass(meta):
        def __new__(cls, name, this_bases, d):
            return meta(name, bases, d)
    return type.__new__(metaclass, "NewBase", (), {})

class EvalfMixin(object):
  pass

class Basic(with_metaclass(ManagedProperties)):
  pass

class Expr1(Basic, EvalfMixin):
  pass

class Expr2(EvalfMixin, Basic):
  pass

assert Expr1.__class__ is ManagedProperties
assert Expr2.__class__ is ManagedProperties

# issue 1390
class desc(object):
    def __get__(self, instance, owner):
        return 5

class A:
    x = desc()

assert A.x == 5

# __set_name__ is called whatever the name
seen = []
class Descriptor:
    def __set_name__(self, owner, name):
        seen.append(name)

type("Box", (), {"__doc__": Descriptor(), "x": Descriptor()})
assert seen == ["__doc__", "x"]

# issue 1392
class A():
    b = "This is b"
    message = "This is a"

    def __init__(self):
        self.x = 5

assert "b" in A.__dict__
assert "message" in A.__dict__
assert "__init__" in A.__dict__

# a __dict__ the class defines is kept
class Box:
    @property
    def __dict__(self):
        return {"public": 1}

assert Box().__dict__ == {"public": 1}

d = A.__dict__["__dict__"]
try:
    d.b
    raise Exception("should have raised AttributeError")
except AttributeError:
    pass

# super() with multiple inheritance
trace = []

class A:
  pass

class B:
  def __init__(self):
    trace.append("init B")

class C(A, B):
  def __init__(self):
    superinit = super(C, self).__init__
    superinit()

C()
assert trace == ['init B']

# issue 1457
class CNS:
    def __init__(self):
        self._dct = {}
    def __setitem__(self, item, value):
        self._dct[item.lower()] = value
    def __getitem__(self, item):
        return self._dct[item]

class CMeta(type):
    @classmethod
    def __prepare__(metacls, name, bases, **kwds):
        return {'__annotations__': CNS()}

class CC(metaclass=CMeta):
    XX: 'ANNOT'


# similar to issue 600: == with subclassing
class A_eqWithoutOverride:
    pass

class B_eqWithoutOverride(A_eqWithoutOverride):
    pass

a_eqWithoutOverride = A_eqWithoutOverride()
b_eqWithoutOverride = B_eqWithoutOverride()
assert (a_eqWithoutOverride == a_eqWithoutOverride)
assert (b_eqWithoutOverride == b_eqWithoutOverride)
assert (a_eqWithoutOverride != b_eqWithoutOverride)
assert not (a_eqWithoutOverride == b_eqWithoutOverride)
assert (b_eqWithoutOverride != a_eqWithoutOverride)
assert not (b_eqWithoutOverride == a_eqWithoutOverride)

# issue 1488
class Foobar:

    class Foo:

        def __str__(self):
            return "foo"

    class Bar(Foo):

        def __init__(self):
            super().__init__()

        def __str__(self):
            return "bar"

assert str(Foobar.Bar()) == "bar"

# super() in a function outside of a class
def f():
    super()

try:
    f()
    raise Exception("should have raised RuntimeError")
except RuntimeError as exc:
    assert exc.args[0] == "super(): no arguments"

# super() with a single argument
# found in https://www.artima.com/weblogs/viewpost.jsp?thread=236278
class B:
    a = 1

class C(B):
    pass

class D(C):
    sup = super(C)

d = D()
assert d.sup.a == 1

# class attributes set to builtin functions became *static* methods for
# instances (is this documented ?)
def not_builtin(instance, x):
    return x

class WithBuiltinFuncs:

    builtin_func = abs
    not_builtin_func = not_builtin

    def test(self):
        # self.not_builtin_func(x) is self.__class__.not_builtin_func(self, x)
        assert self.not_builtin_func(3) == 3
        # self.builtin_func(x) is self.__class__.builtin_func(x)
        assert self.builtin_func(-2) == 2

WithBuiltinFuncs().test()

# Set attributes with aliased names
class A:

    def __init__(self):
        self.length = 0


a = A()
a.message = "test"
assert a.__dict__["message"] == "test"
assert a.length == 0

# an attribute spelled like a method of JavaScript objects
class HasOwnAttribute:
    pass

has_own = HasOwnAttribute()
has_own.hasOwnProperty = 13
assert has_own.hasOwnProperty == 13
assert vars(has_own) == {"hasOwnProperty": 13}

# issue 1551
class MyClass:

    def __init__(self):
       self.x = 1

    def __getattribute__(self, name):
        raise Exception("This will never happen")


m = MyClass()
try:
    m.x
except Exception as exc:
    assert exc.args[0] == "This will never happen"

# issue 1737
class A: pass

class B(A): pass

assert A.__bases__ == (object,)
assert B.__bases__ == (A,)

assert object.__bases__ == ()
assert type.__bases__ == (object,)
assert type.__mro__ == (type, object)
assert object.mro() == [object]
assert list.__bases__ == (object,)

try:
    type.mro()
    raise AssertionError('should have raised TypeError')
except TypeError:
    pass

# issue 1740
class A:

    class B:
        def __init__(self):
            pass

    B()

# issue 1779
class A:
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        t.append('I am A')

t = []

class MetaB(type):
    def __call__(cls, *args, **kwargs):
        t.append('MetaB Call')
        self = super().__call__(*args, **kwargs)  # create
        return self


class B(metaclass=MetaB):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        t.append('I am B')

class C(B, A):
  pass

c = C()
assert t == ['MetaB Call', 'I am A', 'I am B']

del t[:]

D = type('C', (B, A,), {})

d = D()
assert t == ['MetaB Call', 'I am A', 'I am B']

# issue 1884
assert_raises(SyntaxError, exec, 'class(x):\n pass')

# reference to class inside class definition raises NameError
assert_raises(NameError, exec, "class A:\n A")

# except with __future__ annotations
exec("""from __future__ import annotations
class A:
    x: A

assert A.__annotations__ == {'x': 'A'}
""", {})

# mangle attributes for augmented assignments
class A:

  def __init__(self):
      self.__scale = 1

  def upscale(self):
      assert self.__scale == 1
      self.__scale += 1

a = A()
a.upscale()
assert a._A__scale == 2

# setting attribute __class__ inside a class definition
class A:

  @property
  def __class__(self):
    return 99

assert A.__class__ is type
assert type(A.__dict__['__class__']) is property
assert A().__class__ == 99

# issue 2033
class Meta(type):
    def __new__(cls, name, bases, namespace):
        assert namespace.get("__qualname__", None) == "Foo"
        return super().__new__(cls, name, bases, namespace)

class Foo(metaclass=Meta):
    pass

# issue 2038
class Slotted:
    __slots__ = { "slot" }

assert Slotted.__slots__ == {"slot"}
assert str(Slotted.slot) == "<member 'slot' of 'Slotted' objects>"

s = Slotted()
s.slot = 42
assert Slotted.slot.__get__(s) == 42
assert s.slot == 42

assert_raises(AttributeError, setattr, s, 'x', 9)

# __slots__ cannot ask for a __dict__ a base already gives
class Plain:
    pass

class NoSlot:
    __slots__ = ()

assert_raises(TypeError, type, 'B', (Plain,), {'__slots__': ('__dict__',)})
assert_raises(TypeError, type, 'B', (), {'__slots__': ('__dict__', '__dict__')})
assert_raises(TypeError, type, 'B', (Plain, NoSlot), {'__slots__': ('__dict__',)})
assert_raises(TypeError, type, 'B', (Exception,), {'__slots__': ('__dict__',)})
type('B', (), {'__slots__': ('__dict__', '__weakref__')})
type('B', (NoSlot, Plain), {'__slots__': ('__dict__',)})

# issue 2039
assert isinstance(classmethod(print), classmethod)
assert isinstance(staticmethod(print), staticmethod)
assert isinstance(property(print), property)

# isinstance() takes a tuple of types, not a list
for classes in ([str, int], [], (str, [int])):
    assert_raises(TypeError, isinstance, 1, classes)
assert isinstance(1, (str, (bytes, int)))

# issue 2043
class HasClassMethod:
    @classmethod
    def class_method(cls): pass

assert isinstance(HasClassMethod.class_method.__dict__, dict)

# issue 2057
trace = []

class PluginBase:
    @classmethod
    def __init_subclass__(cls, **kwargs):
        trace.append((cls, PluginBase))
        super().__init_subclass__(**kwargs)


class Client:
    # this is implicitly a @classmethod
    def __init_subclass__(cls, **kwargs):
        trace.append((cls, Client))
        super().__init_subclass__(**kwargs)


class Plugin(Client, PluginBase):
    def __init_subclass__(cls, **kwargs):
        trace.append((cls, Plugin))
        super().__init_subclass__(**kwargs)


class Plugin1(Plugin):
    pass

assert trace == [(Plugin, Client),
                 (Plugin, PluginBase),
                 (Plugin1, Plugin),
                 (Plugin1, Client),
                 (Plugin1, PluginBase)]

# `klass.x = y` is `klass.__class__.__setattr__(klass, x, y)`
t = []
class Meta(type):

  def __setattr__(cls, attr, value):
    t.append('Meta setattr')
    type.__setattr__(cls, attr, value)

class A(metaclass=Meta):
    ONE = 1

assert not t
A.TWO = 2
assert len(t) == 1

# bases of a class may not be classes
t = []

class Base:

  def __new__(cls, *args):
    t.append('new')
    return object.__new__(cls)

  def __init__(*args):
    t.append('init')

  def f(self):
    return 99

base = Base()
assert t == ['new', 'init']
base.g = 12

base2 = Base()
assert len(t) == 4

base2.truc = 754

class A(base, base2):
  x = 8

assert len(t) == 6

assert hasattr(Base, '__mro__')
assert not hasattr(A, '__mro__')

assert A.f() == 99
assert not hasattr(A, "g") # although A.__bases__[0] has "g"

assert not isinstance(A, type)

assert A.__class__ is Base

class B(list[int]):
  pass

# class with abstract method cannot be instanciated
import abc

class AbstractClass(metaclass=abc.ABCMeta):

    @abc.abstractmethod
    def abstractMethod1(self):
        pass


class ConcreteClass(AbstractClass):

    def __init__(self):
        self.me = "me"


assert_raises(TypeError, ConcreteClass)

# instances of a class that defines __eq__ and not __hash__
# are not hashable
class A:

  def __eq__(self, other):
    return True

hash(A)
assert_raises(TypeError, hash, A())

# metaclass __new__ and __init__ receive extra keyword arguments
class Meta(type):

  def __new__(meta, name, bases, ns, **kw):
      assert kw == {'x': 9}
      return type.__new__(meta, name, bases, ns)

  def __init__(cls, name, bases, ns, **kw):
      assert kw == {'x': 9}

class A(x=9, metaclass=Meta):
    pass

# create classes with type()
t = []

class Meta(type):

    def __new__(*args):
        t.append('new')
        return type.__new__(*args)

    def __init__(*args):
        t.append('init')


class B(metaclass=Meta):
    pass

assert t == ['new', 'init']

C = type('C', (B,), {'x': 1})
assert C.__class__ is Meta
assert t == ['new', 'init', 'new', 'init']

assert_raises(TypeError, type, 'D', (), {'x': 1}, metaclass=Meta)

D = type('D', (), {'x': 1})
assert D.__class__ is type

# issue 2159
class A:
  @property
  def m(self):
    return 1

assert A().m == 1

class B(A):
 @property
 def m(self):
   return super().m + 1

assert B().m == 2

# if A.__new__ returns a instance of a subclass of A, call A.__init__
t = []
class A:

  def __new__(cls):
      return object.__new__(B)

  def __init__(self, *args):
      t.append('init A')

class B(A):
  pass

A()
assert t == ['init A']

# report error when a property has no setter
class A:

  @property
  def x(self):
    return 'I am x'

a = A()
assert a.x == 'I am x'

assert_raises(AttributeError, setattr, a, 'x', 'coucou',
  msg="property 'x' of 'A' object has no setter")

# a property with a deleter and no setter runs the deleter on del
class A:

  def __init__(self):
    self.log = []

  @property
  def x(self):
    return 'I am x'

  @x.deleter
  def x(self):
    self.log.append('deleted')

a = A()
del a.x
assert a.log == ['deleted']
delattr(a, 'x')
assert a.log == ['deleted', 'deleted']
assert_raises(AttributeError, setattr, a, 'x', 'coucou',
  msg="property 'x' of 'A' object has no setter")

# and without a deleter, del says so
class A:

  @property
  def x(self):
    return 'I am x'

assert_raises(AttributeError, delattr, A(), 'x',
  msg="property 'x' of 'A' object has no deleter")

# issue 2434
class A:
    def f(self, __v, **__kw):
        assert __v == 1
        assert _A__v == 1
        assert __kw == {'x': 2}
        assert _A__kw == {'x': 2}

A().f(1, x=2)
assert A.f.__code__.co_varnames == ('self', '_A__v', '_A__kw')

# a method keeps the __qualname__ the compiler gave it
def outer():
    class Box:
        def f(self):
            pass
    return Box

def free(self):
    pass

assert outer().f.__qualname__ == 'outer.<locals>.Box.f'
assert type("Made", (), {"free": free}).free.__qualname__ == 'free'

# issue 2435
class A:
    a = "-".join

assert A().a(['a', 'b']) == 'a-b'

# '__dict__' and '__weakref__' in __slots__ do not fix the instance layout
class WithX:
    __slots__ = ('x',)

class WithY:
    __slots__ = ('y',)

class Markers:
    __slots__ = ('__dict__', '__weakref__')

class C(Markers, WithX):
    pass

class C(WithX, Markers):
    pass

assert_raises(TypeError, type, 'C', (WithX, WithY), {})

# setting a classmethod
class A:

  @classmethod
  def f(cls, value):
      return value

  def g(self, value):
      self.__class__.func = self.__class__.f
      return self.__class__.func(value)

a = A()

assert a.f(5) == 5
assert a.g(77) == 77

# issue 2452
class C:
    def __init__(self, x):
        self.x = x

    def __eq__(self, other):
        return self.x == other.x

    def __hash__(self):
        return 'strings are not allowed'


c = C(5)
assert_raises(TypeError, hash, c,
    msg='__hash__ method should return an integer')
s = set()
assert_raises(TypeError, exec, "c in s", globals(),
    msg="cannot use 'C' as a set element (__hash__ method should return an integer)")

# issue 2467
class MyClass(object):
    @staticmethod
    def __call__(arg):
        return arg

assert MyClass.__call__(42) == 42

# a builtin as __call__ has no __get__: it is called without the instance
rows = [1, 2]

class Clearer:
    __call__ = rows.clear

assert Clearer()() is None
assert rows == []

class Appender:
    __call__ = rows.append

Appender()(5)
assert rows == [5]

class Upper:
    __call__ = "abc".upper

assert Upper()() == "ABC"

class Length:
    __call__ = len

assert Length()([1, 2]) == 2
assert_raises(TypeError, Length())

class FromKeys:
    __call__ = dict.fromkeys

assert FromKeys()(["a"]) == {"a": None}

class Function:
    def __call__(self, x):
        return (type(self).__name__, x)

assert Function()(1) == ("Function", 1)

# __static_attributes__, new in Python 3.13
class C:
    def f(self):
        self.x = 1
        self.y = 2
        self.x = 3   # check deduplication

    def g(self, obj):
        self.y = 4
        self.z = 5

        def h(self, a):
            self.u = 6
            self.v = 7

        obj.self = 8

assert sorted(C.__static_attributes__) == ["u", "v", "x", "y", "z"]

class A:

  def f(self):
    self.x = 8
    self.y[3] = 7
    self.z()

assert sorted(A.__static_attributes__) == ['x']

# issue 2533
class A:
  if True:
    x = 9
  assert x == 9

# a class statement that raises leaves its frame
class Checked:
    def __init_subclass__(cls, **kw):
        raise TypeError("refused")

def make_checked():
    try:
        class C(Checked):
            pass
    except TypeError as error:
        return str(error)

def make_raising():
    try:
        class C:
            raise ValueError("from the body")
    except ValueError as error:
        return str(error)

def run(f):
    try:
        value = f()
    except Exception:
        value = "escaped"
    return value

assert run(make_checked) == "refused"
assert run(make_raising) == "from the body"

# issue 2555
class MyClass:

    def another_method(self):
        return "another_method"

    def method(self):
        self.method = self.another_method
        return 'method'

a = MyClass()
assert a.method() == 'method'
assert a.method() == 'another_method'

# issue 2614
class A:
  pass

assert_raises(TypeError, object.__init__, A(), 1)

class Foo:
  def __init__(self, foo_id, **kwargs):
    super().__init__(**kwargs)
    self.foo_id = foo_id

expected = "object.__init__() takes exactly one argument (the instance to initialize)"
assert_raises(TypeError, Foo, foo_id=1, bar_id=2,
  msg=expected)

t = {'x': 1}
assert_raises(TypeError, Foo, foo_id=1, bar_id=2,
  msg=expected)

Foo(foo_id=1)
Foo(foo_id=1, **{})

# resetting __getattribute__ and __getattr__
class Meta(type):
  pass

class A(metaclass=Meta):

  def __getattr__(self, attr):
    return 555

  def f(self):
    pass

class B(A):
    pass

try:
  A.g
except AttributeError:
  pass

a = A()

A.__getattr__ = lambda obj, attr: 101

assert A().g == 101

A.__getattribute__ = lambda obj, attr: 104

assert A().h == 104
assert B().h == 104

del A.__getattribute__

assert A().h == 101
assert B().h == 101

del A.__getattr__

assert not hasattr(A(), 'h')
assert not hasattr(B(), 'h')

# issue 2665
class A:
    def __init__(self):
        super().__init__(1)

assert_raises(TypeError, A)

# PR 2711
class C:

    def m(self):
        def f(*, __x=1):
            return __x
        return f()

assert C().m() == 1

# PR 2729
class C:

    def __reduce__(self):
      return (C, ('marker',))

assert C().__reduce_ex__(2) == (C, ('marker',))

# PR 2741
class S:
    __slots__ = ('a', '__dict__')

S().b = 2

# PR 2742
class P:
    __slots__ = ('__priv',)
    def __init__(self, v):
        self.__priv = v

assert P(5)._P__priv == 5

# PR 2743
class T:
    __slots__ = ('a',)

t = T()
assert t.__getstate__() is None  # after

t.a = 1
assert t.__getstate__() == (None, {'a': 1})  # after

# a slot whose descriptor was deleted can no longer be written
del T.a
assert_raises(AttributeError, setattr, t, 'a', 2)

# PR 2746
class Meta(type):

    def __eq__(self, other):
        return self.tag == other.tag

A = Meta('X', (), {'tag': 1})
B = Meta('X', (), {'tag': 1})
assert A == B

# PR 2982
class B:
    pass

assert type('S', (B,), {}) in B.__subclasses__()

# PR 2985
class C:

    def m(self):
        pass

assert hash(C().m) != hash(C().m)

# PR 2988
class B:
    pass

class Leaf(B):
    __slots__ = ()

o = Leaf()
o.x = 1

# PR 2989
assert hash((1).__add__) == hash((1).__add__)

# PR 2990
assert (1).__add__.__qualname__ == 'int.__add__'

# PR 2991
assert not list[int].__unpacked__

# PR 2992
class C:

    def m(self):
        "doc"

assert C().m.__doc__ == 'doc'

# PR 2996
class Meta(type):

    def __getitem__(cls, k):
        return k

class G(metaclass=Meta):
    pass

assert G['x'] == 'x'

# __class_getitem__ receives the key as written, and a builtin generic keeps
# its arguments in a tuple
class Box:
    def __class_getitem__(cls, key):
        return key

assert Box[3] == 3 and Box[3, 4] == (3, 4) and Box[(3,)] == (3,)
assert list[int].__args__ == (int,) and dict[str, int].__args__ == (str, int)

# PR 3004
class A:

    def __eq__(self, other):
        return NotImplemented

a = A()
assert a == a

# a str subclass in __slots__ is one name, and the declaration is kept
class Name(str):
    def __iter__(self):
        return iter(['other'])

for declaration in (Name('field'), (Name('field'),)):
    class Box:
        __slots__ = declaration
    for Box in (Box, type('Box', (), {'__slots__': declaration})):
        assert hasattr(Box, 'field') and not hasattr(Box, 'other')
        assert Box.__slots__ is declaration
        box = Box()
        box.field = 1
        assert box.field == 1

# a metaclass __getattribute__ is called with the class and the name
class Meta(type):
    def __getattribute__(cls, name):
        if name == "hidden":
            raise AttributeError("custom message")
        return super().__getattribute__(name)

class WithFallback(Meta):
    def __getattr__(cls, name):
        return "fallback"

class A(metaclass=Meta):
    x = 1

class B(metaclass=WithFallback):
    x = 1

assert A.x == 1
assert A.__name__ == "A"
assert getattr(A, "nothing", 0) == 0
assert not hasattr(A, "hidden")
assert getattr(A, "hidden", 0) == 0
try:
    A.hidden
    raise AssertionError("A.hidden did not raise")
except AttributeError as exc:
    assert str(exc) == "custom message", str(exc)
assert B.x == 1
assert B.hidden == "fallback"

# PR 3030
class L(list):

    def size(self):
        return super(L, self).__len__()

assert L([1, 2]).size() == 2

# PR 3035
class C:
  __module__ = 'other'

assert C.__module__ == 'other'

# PR 3170
class Base:

    @property
    def prop(self):
        return "value"

class Derived(Base):

    pass

assert type(super(Derived, Derived).prop) is property

# PR 3172
class A:

    value = 0

class B:

    value = 1

class C(A):
    pass

class D(C):
    pass

C.__bases__ = (B,)
assert D.value == 1

# PR 3173
class A: pass
class B: pass
class X(B): pass

assert B.__subclasses__() == [X]

X.__bases__ = (A,)
assert B.__subclasses__() == []

# PR 3179
assert_raises(TypeError, type, "P", (), {"__slots__": ("x,y",)},
    msg="__slots__ must be identifiers")


assert_raises(TypeError, type, "P", (), {"__slots__": (1,)},
    msg="__slots__ items must be strings, not 'int'")

assert_raises(TypeError, type, "P", (), {"__slots__": ("__dict__", "__dict__")},
    msg="__dict__ slot disallowed: we already got one")

# PR 3181
A = type("A", (), {"__call__": lambda self: "A"})
B = type("B", (), {"__call__": lambda self: "B"})

class C(A):
    pass

C.__bases__ = (B,)
assert C()() == 'B'

# PR 3186
A = type("A", (), {"__slots__": ("x",)})
B = type("B", (A,), {"__slots__": ("x",)})
b = B()
b.x = 2
_ = A.x.__set__(b, 1)
assert b.x == 2

# PR 3196
Box = type("Box", (), {"__class_getitem__": staticmethod(lambda key: key)})
assert Box.__class_getitem__(3) == 3

# PR 3199
Box = type("Box", (), {"__dict__": property(lambda self: {"public": 1})})
assert Box().__dict__ == {'public': 1}

# __getattribute__ sees a method read for a call too, and may replace it
reads = []
class Watched:
    def method(self):
        return 'the method'

    def __getattribute__(self, name):
        reads.append(name)
        if name == 'known':
            return lambda: 'known called'
        return object.__getattribute__(self, name)

    def known(self):
        return 'the method'

watched = Watched()
assert watched.method() == 'the method' and reads == ['method']
assert watched.known() == 'known called'
class Derived(Watched):
    pass

reads.clear()
Derived().method()
assert reads == ['method']

# the default repr of an instance names its identity, as an address
class Plain:
    pass

plain = Plain()
shown = repr(plain)
assert shown.startswith('<') and shown.endswith('>'), shown
assert f' object at {hex(id(plain))}' in shown, shown
assert str(plain) == shown and repr(Plain()) != shown

print('passed all tests..')
