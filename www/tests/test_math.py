import math

from tester import assertRaises, assert_raises, self

def almost_equal(actual, expected):
    return abs(actual - expected) < 0.00001

assert math.acos(0.57) == 0.9642904715818097
assert math.acos(1) == 0.0
assert math.acos(-1) == 3.141592653589793
assert math.acos(0) == 1.5707963267948966

assert math.acosh(45) == 4.499686190671499
assert math.acosh(30) == 4.0940666686320855
assert math.acosh(1) == 0.0
assert math.acosh(10) == 2.993222846126381
assert math.acosh(90) == 5.192925985263684

assert math.asin(0) == 0.0
assert math.asin(1) == 1.5707963267948966
assert math.asin(0.5) == 0.5235987755982989
assert math.asin(-1) == -1.5707963267948966

assert math.asinh(45) == 4.49993310426429
assert math.asinh(30) == 4.09462222433053
assert almost_equal(math.asinh(1), 0.881373587019543)
assert math.asinh(10) == 2.99822295029797
assert math.asinh(90) == 5.192987713658941

assert math.atan(0) == 0.0
assert math.atan(1) == 0.7853981633974483
assert math.atan(0.5) == 0.4636476090008061
assert math.atan(-1) == -0.7853981633974483

assert math.factorial(0) == 1
assert math.factorial(1) == 1
assert math.factorial(2) == 2
assert math.factorial(5) == 120
# issue 1856
assertRaises(TypeError, math.factorial, 5.)

assert almost_equal(math.acosh(1), 0)

assert almost_equal(math.asinh(0), 0)
assert almost_equal(math.asinh(1), 0.88137358701954305)

assert math.trunc(1.9) == 1.0

assert math.ceil(0.5) == 1
assert math.ceil(1.0) == 1
assert math.ceil(1.5) == 2
assert math.ceil(-0.5) == 0

assert math.ldexp(float("inf"), -10 ** 20) == float("inf")

assert almost_equal(math.log1p(1 / math.e-1), -1)
assert almost_equal(math.log1p(0), 0)
assert almost_equal(math.log1p(math.e - 1), 1)
assert almost_equal(math.log1p(1), math.log(2))

assert almost_equal(math.acosh(1), 0)
assert almost_equal(math.acosh(2), 1.3169578969248168)

assert math.isinf(math.asinh(float("inf")))

assert almost_equal(math.asinh(0), 0)
assert almost_equal(math.asinh(1), 0.88137358701954305)

assert almost_equal(math.asinh(-1), -0.88137358701954305)

assert almost_equal(math.atanh(0), 0)
assert almost_equal(math.atanh(0.5), 0.54930614433405489)

assert almost_equal(math.atanh(-0.5), -0.54930614433405489)

assert math.isnan(math.atanh(float("nan")))

assert math.trunc(1.9) == 1.0

class foo(object):

    def __trunc__(self):
        return "truncated"


assert math.trunc(foo()) == "truncated"

assert math.copysign(1.0, -5) == -1.0
assert math.copysign(-1.0, 5) == 1.0

assert almost_equal(math.ceil(0.5), 1)
assert almost_equal(math.ceil(1.0), 1)
assert almost_equal(math.ceil(1.5), 2)
assert almost_equal(math.ceil(-0.5), 0)

assert almost_equal(math.ceil(-1.0), -1)
assert almost_equal(math.ceil(-1.5), -1)

class TestCeil:

  def __ceil__(self):
      return 42


assert almost_equal(math.ceil(TestCeil()), 42)

class StrangeCeil:

    def __ceil__(self):
        return "this is a string"


assert math.ceil(StrangeCeil()) == "this is a string"

# tests for math.nan and math.inf (some tests could be shared with py_float.js)
assert math.nan != math.nan
assert math.inf > 10
assert math.inf > -10
assert -math.inf < 10
assert -math.inf < -10

# tests for math.isclose
cases = [
    {'a': 1e10, 'b': 1.00001e10, 'rel_tol': 1e-09, 'abs_tol': 0.0},
    {'a': 1e-7, 'b': 1e-8, 'rel_tol': 1e-09, 'abs_tol': 0.0},
    {'a': 1e-8, 'b': 1e-9, 'rel_tol': 1e-09, 'abs_tol': 0.0},
    {'a': 1e10, 'b': 1.0001e10, 'rel_tol': 1e-09, 'abs_tol': 0.0},
    {'a': 1.0, 'b': 1.0, 'rel_tol': 1e-09, 'abs_tol': 0.0},
    {'a': 1.0, 'b': 1.01, 'rel_tol': 1, 'abs_tol': 0.0},
    {'a': 1.0, 'b': 1.01, 'rel_tol': 0.001, 'abs_tol': 0.0},
    {'a': math.nan, 'b': math.nan, 'rel_tol': 1e-09, 'abs_tol': 0.0},
    {'a': math.inf, 'b': 10, 'rel_tol': 1e-09, 'abs_tol': 0.0}
]
expected = [False, False, False, False, True, True, False, False, False]
for case, result in zip(cases, expected):
    assert math.isclose(**case) == result

# issue 204
m, e = math.frexp(abs(123.456))
assert m == 0.9645
assert m * (1 << 24) == 16181624.832

# issue 433
# Floats should not test for equality !
def my_isclose(a, b, rel_tol=1e-09, abs_tol=1e-09):
    if a == b:
        return True
    diff = abs(a-b)
    return diff <= abs(a)*rel_tol or diff <= abs(b)*rel_tol or diff <= abs_tol

assert my_isclose(10 ** 1j, (-0.6682015101903132 + 0.7439803369574931j))
assert my_isclose(10.5 ** (3 + 1j), (-814.610144261598 + 822.4998197514079j))

assert my_isclose(math.e ** 1j, (0.5403023058681398 + 0.8414709848078965j))

assert my_isclose((1 + 2j) ** 1j, (0.2291401859804338 + 0.23817011512167555j))

# issue 924
assert math.gcd(234, 78) == 78

# issue 1108
assert math.copysign(1.0, -0.0) == -1.0

# issue 1109
assert my_isclose(math.expm1(1e-5), 0.000010000050000166668), math.expm1(1e-5)

# issue 1110
assert math.log10(1000) == 3.0

# issue 1111
log1p = math.log1p(1e-5)
assert (log1p == 0.00000999995000033333 or # CPython, Edge
        log1p == 0.000009999950000333332) # Firefox, Chrome

# issue 1112
assert math.gamma(2) == 1.0

# issue 1113
assert math.lgamma(2) == 0.0

# issue 1246
assertRaises(TypeError, math.cos)

# issue 1308
assert math.factorial(69) == 171122452428141311372468338881272839092270544893520369393648040923257279754140647424000000000000000

# issue 1312
assert math.comb(5, 2) == 10
assert math.comb(69, 12) == 8815083648488

assert math.perm(69, 12) == 4222439171759589580800

x = math.prod(range(1, 33))
assert x == 263130836933693530167218012160000000

assert math.isqrt(x) == 512962802680363491

y = math.factorial(69)
assert math.isqrt(y) == 13081378078327271990661335578798848847474255303826

assert math.dist([1, 2, 3], [4, 5, 6]) == 5.196152422706632

# issue 1314
assert math.gcd(pow(2, 53) - 2, 2) == 2
assert math.gcd(pow(2, 53) - 1, 2) == 1

# issue 1397
assert math.dist((1.0, 1.0), (1.5, 0.0))  == 1.118033988749895

# issue 1401
class Angle(float):
    def __new__(cls, angle, point):
        return super().__new__(cls, angle)
    def __init__(self, angle, point):
        self.points = point

x = Angle(36.9, (1,2))
y = Angle(53.1, (3,4))

assert (x, x + y, x < y, x ** 0.5) == (36.9, 90.0, True, 6.074537019394976)
assert almost_equal(math.sin(x), -0.7167370231606575)
assert (abs(x), int(x), math.log(x)) == \
       (36.9, 36, 3.6082115510464816)

# issue 1590
assert math.acosh(1e155) == 357.593836594637

# issue 1591
assert math.lgamma(1e3) == 5905.220423209181

# issue 1594
for x in [-1, -1.0, 0, 0.0, float('-inf')]:
    assertRaises(ValueError, math.gamma, x)

# issue 1758
assert math.dist((0,0),(1,0)) == 1.0

# issue 1759
assert math.ceil(5) == 5

# issue 1784
assert str(math.pow(1, 1)) == "1.0"
assert str(math.pow(1, 0.5)) == "1.0"

# issue 1811
assert math.hypot(1) == 1.0
assert math.hypot() == 0

# issue 1813
assert math.log2(1 << 53) == 53.0
assert math.log2((1<<53) + 657889) == 53.00000000010537

assert math.log2(1 << 1024) == 1024
assert math.log(1 << 1024) == 709.782712893384
assert math.log10(1 << 1024) == 308.25471555991675, math.log10(1 << 1024)

assert math.log1p(1 << 1024 - 1) == 709.0895657128241
try:
    math.log1p(1 << 1024)
    raise Exception("should have riased OverflowError")
except OverflowError:
    pass

# issue 1842
assert not math.isclose(0.1, 0)

# issue 1957
assert math.isclose(math.gamma(-26.7), -9.622839430100812e-28)

assert math.gamma(0.25) == 3.6256099082219087
assert math.gamma(-0.25) == -4.90166680986071

assert math.gamma(1.25) == 0.9064024770554773
assert math.gamma(0.75) == 1.2254167024651779
assert math.gamma(0.25) == 3.6256099082219087
assert math.gamma(-0.25) == -4.90166680986071, math.gamma(-0.25)
assert math.gamma(-0.75) == -4.834146544295877

args = [-26.7, 0.25, -0.25, 1.25, 0.75, -0.75]
expected = [-62.208243223652396,
1.2880225246980772,
1.5895753125511862,
-0.0982718364218127,
0.203280951431295,
1.5757045971498584]

for x, r in zip(args, expected):
    assert math.isclose(math.lgamma(x), r)

# issue 1989
assert_raises(ValueError, math.log, 0, msg="math domain error")
assert_raises(ValueError, math.log10, 0, msg="math domain error")
assert_raises(ValueError, math.log2, 0, msg="math domain error")

# rewriting of math.comb
math.comb(1200, 575)

# issue2053
assert math.hypot(1, 1) == 1.4142135623730951
assert math.hypot(1.0, 1) == 1.4142135623730951
assert math.hypot(1, 1.0) == 1.4142135623730951

# issue 2168
assert_raises(ValueError, math.log2, -10, msg='math domain error')
assert_raises(ValueError, math.log, 10, -1, msg='math domain error')
assert_raises(ValueError, math.log, 10, 0, msg='math domain error')

assert_raises(ZeroDivisionError, math.log, 10, 1)

# issue 2259 (sumprod, new in Python 3.12)
# Core functionality
sumprod = math.sumprod

self.assertEqual(sumprod(iter([10, 20, 30]), (1, 2, 3)), 140)
self.assertEqual(sumprod([1.5, 2.5], [3.5, 4.5]), 16.5)
self.assertEqual(sumprod([], []), 0)

from fractions import Fraction
from decimal import Decimal
# Type preservation and coercion
for v in [
    (10, 20, 30),
    (1.5, -2.5),
    (Fraction(3, 5), Fraction(4, 5)),
    (Decimal(3.5), Decimal(4.5)),
    (2.5, 10),             # float/int
    (2.5, Fraction(3, 5)), # float/fraction
    (25, Fraction(3, 5)),  # int/fraction
    (25, Decimal(4.5)),    # int/decimal
]:
    for p, q in [(v, v), (v, v[::-1])]:
        expected = sum(p_i * q_i for p_i, q_i in zip(p, q, strict=True))
        actual = sumprod(p, q)
        self.assertEqual(expected, actual)
        self.assertEqual(type(expected), type(actual))

# issue 2264
nextafter = math.nextafter

assert nextafter(4, 5) == 4.000000000000001
assert nextafter(4.5, 5) == 4.500000000000001
assert nextafter(4.5, 4) == 4.499999999999999
assert nextafter(4, 4.0) == 4.0

assert nextafter(4.5, 4.6, steps=5) == 4.500000000000004
assert nextafter(4.5, 4.8, steps=10) == 4.500000000000009

assert nextafter(4.5, 4.1, steps=10) == 4.499999999999991

assert nextafter(23.53, 30, steps=10) == 23.530000000000037
assert nextafter(23.53, 30, steps=50000) == 23.530000000177637

assert nextafter(23.53, 30, steps=4000000000) == 23.530014210854716
assert nextafter(23.53, 30, steps=5000000000) == 23.530017763568395

assert nextafter(23.53, 20, steps=4000000000) == 23.529985789145286
assert nextafter(23.53, 20, steps=5000000000) == 23.529982236431607

assert nextafter(4, 3.999999, steps=5000000000000) == 3.999999

# issue 2277
nan, inf = float('nan'), float('inf')
assert math.isnan(nextafter(nan, 0))
assert math.isnan(nextafter(0, nan))
assert math.isnan(nextafter(inf, nan))
assert math.isnan(nextafter(nan, inf))
assert nextafter(inf, 0) == 1.7976931348623157e+308

assert nextafter(0, inf) == 5e-324

# issue 2361
def f():
    pass

assert_raises(TypeError, math.sqrt, f,
    msg = "must be real number, not function")

# PR 2727
assert_raises(ValueError, math.fsum, [float('inf'), float('-inf')])

# issue 2640: math.ulp
import sys

assert math.ulp(sys.float_info.max) == 1.99584030953472e+292
assert math.ulp(-sys.float_info.max) == 1.99584030953472e+292
assert math.ulp(int(sys.float_info.max)) == 1.99584030953472e+292
assert math.ulp(-int(sys.float_info.max)) == 1.99584030953472e+292
assert math.ulp(0.0) == 5e-324
assert math.ulp(-0.0) == 5e-324
assert math.ulp(0) == 5e-324
assert math.ulp(False) == 5e-324
assert math.ulp(True) == 2.220446049250313e-16
assert math.ulp(1.0) == 2.220446049250313e-16
assert math.ulp(-1.0) == 2.220446049250313e-16
assert math.ulp(1) == 2.220446049250313e-16
assert math.ulp(-1) == 2.220446049250313e-16
assert math.ulp(2.0) == 4.440892098500626e-16
assert math.ulp(-2.0) == 4.440892098500626e-16
assert math.ulp(0.5) == 1.1102230246251565e-16
assert math.ulp(5e-324) == 5e-324
assert math.ulp(-5e-324) == 5e-324
assert math.ulp(sys.float_info.min) == 5e-324
assert math.ulp(math.nextafter(sys.float_info.min, 0.0)) == 5e-324
assert math.ulp(math.nextafter(1.0, 0.0)) == 1.1102230246251565e-16
assert math.ulp(math.nextafter(sys.float_info.max, 0.0)) == 1.99584030953472e+292
assert math.ulp(1 << 53) == 2.0
assert math.ulp(-(1 << 53)) == 2.0
assert math.ulp(float('inf')) == float('inf')
assert math.ulp(float('-inf')) == float('inf')
assert math.isnan(math.ulp(float('nan')))
assert math.isnan(math.ulp(float('-nan')))
assert math.copysign(1.0, math.ulp(float('-nan'))) == -1.0
assert math.ulp(Decimal('1.0')) == 2.220446049250313e-16
assert math.ulp(Fraction(3, 2)) == 2.220446049250313e-16

class _UlpFloat:
    def __init__(self, v):
        self.v = v
    def __float__(self):
        return self.v

class _UlpIndex:
    def __init__(self, v):
        self.v = v
    def __index__(self):
        return self.v

assert math.ulp(_UlpFloat(sys.float_info.max)) == 1.99584030953472e+292
assert math.ulp(_UlpIndex(1)) == 2.220446049250313e-16
assert_raises(OverflowError, math.ulp, 1 << 1024)
assert_raises(OverflowError, math.ulp, -(1 << 1024))
assert_raises(OverflowError, math.ulp, _UlpIndex(1 << 1024))
assert_raises(TypeError, math.ulp, '1.0')
assert_raises(TypeError, math.ulp, 1j)

# a function of math refuses a keyword and a wrong number of arguments
for func in [math.sin, math.cbrt, math.floor, math.isnan, math.ulp]:
    name = func.__name__
    assert_raises(TypeError, func,
        msg=f'math.{name}() takes exactly one argument (0 given)')
    assert_raises(TypeError, func, 1, 2,
        msg=f'math.{name}() takes exactly one argument (2 given)')
    assert_raises(TypeError, func, x=1,
        msg=f'math.{name}() takes no keyword arguments')

for func in [math.atan2, math.copysign, math.ldexp]:
    name = func.__name__
    assert_raises(TypeError, func, 1,
        msg=f'{name} expected 2 arguments, got 1')
    assert_raises(TypeError, func, 1, y=2,
        msg=f'math.{name}() takes no keyword arguments')

print("passed all tests..")
