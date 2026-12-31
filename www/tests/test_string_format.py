#########################
## NEW STYLE FORMAT    ##
## ie, string.format() ##
#########################
#accessing arguments by position
assert '{0}, {1}, {2}'.format('a', 'b', 'c') == 'a, b, c'
assert '{}, {}, {}'.format('a', 'b', 'c')  == 'a, b, c'
assert '{2}, {1}, {0}'.format('a', 'b', 'c') == 'c, b, a'
assert '{2}, {1}, {0}'.format(*'abc') == 'c, b, a'

assert '{0}{1}{0}'.format('abra', 'cad')  == 'abracadabra'

# accessing arguments by name
assert 'Coordinates: {latitude}, {longitude}'.format(latitude='37.24N',
    longitude='-115.81W') == 'Coordinates: 37.24N, -115.81W'

coord = {'latitude': '37.24N', 'longitude': '-115.81W'}
assert 'Coordinates: {latitude}, {longitude}'.format(**coord) == \
    'Coordinates: 37.24N, -115.81W'

#accessing arguments' items:
coord = (3, 5)
assert 'X: {0[0]};  Y: {0[1]}'.format(coord) == 'X: 3;  Y: 5'

assert "repr() shows quotes: {!r}; str() doesn't: {!s}".format('test1',
    'test2') == "repr() shows quotes: 'test1'; str() doesn't: test2"

assert '{:<30}'.format('left aligned') == 'left aligned                  '
assert '{:>30}'.format('right aligned') == '                 right aligned'
assert '{:^30}'.format('centered') == '           centered           '

# use '*' as a fill char
assert '{:*^30}'.format('centered') == '***********centered***********'

# show it always
assert '{:+f}; {:+f}'.format(3.14, -3.14)  == '+3.140000; -3.140000'
# show a space for positive numbers
assert '{: f}; {: f}'.format(3.14, -3.14)  == ' 3.140000; -3.140000'
# show only the minus -- same as '{:f}; {:f}'
assert '{:-f}; {:-f}'.format(3.14, -3.14)  == '3.140000; -3.140000'

# issue #850: str.format doesn't show sign for integer positive numbers
# when requested
# show sign always
assert '{:+}; {:+}; {:+}'.format(1, 0, -1)  == '+1; +0; -1'
# show a space for positive numbers
assert '{: }; {: }; {: }'.format(1, 0, -1)  == ' 1;  0; -1'
# show only the minus -- same as '{:d}; {:d}'
assert '{:-}; {:-}; {:-}'.format(1, 0, -1)  == '1; 0; -1'


# format also supports binary numbers
assert "int: {0:d};  hex: {0:x};  oct: {0:o};  bin: {0:b}".format(42) == \
    'int: 42;  hex: 2a;  oct: 52;  bin: 101010'
# with 0x, 0o, or 0b as prefix:
#brython fix me
#assert "int: {0:d};  hex: {0:#x};  oct: {0:#o};  bin: {0:#b}".format(42) == 'int: 42;  hex: 0x2a;  oct: 0o52;  bin: 0b101010'

assert '{:,}'.format(1234567890) == '1,234,567,890'

points = 19.5
total = 22
#brython fix me
#assert 'Correct answers: {:.2%}'.format(points/total) == 'Correct answers: 88.64%'

assert "The year is {}".format(2010) == 'The year is 2010'

#brython fix me
#assert "{0:{width}.{precision}s}".format('hello world', width=8, precision=5) == 'hello   '


# format objects
class A:

    def __str__(self):
        return 'an A'


assert '{}'.format(A()) == 'an A'

########################
## OLD STYLE FORMAT   ##
## ie, "%xxx" % value ##
########################
# Signed integer decimal, conversion types 'd', 'u' and 'i'
# Signed integer decimal, conversion types 'd', 'u' and 'i'
assert "%5d" % 3 == '    3'
assert "%5d" % 3.3 == '    3'
assert "%5.2d" % 3 == '   03'
assert "%+5d" % 3 == '   +3'
assert "%-5d" % 3 == '3    '
assert "%#5d" % 3 == '    3'
assert "%05d" % 3 == '00003'
assert "%+05d" % 3 == '+0003'
assert "%+05d" % -3 == '-0003'
assert "% 03d" % 3 == " 03"
assert "%0 3d" % 3 == " 03"
assert "%+ 3d" % 3 == " +3"
assert "%- 3d" % 3 == " 3 "
try:
    "%5d" % '3'
    raise Exception('should have raised TypeError')
except TypeError:
    pass

assert "%5i" % 3 == '    3'
assert "%5i" % 3.3 == '    3'
assert "%5.2i" % 3 == '   03'
assert "%+5i" % 3 == '   +3'
assert "%-5i" % 3 == '3    '
assert "%#5i" % 3 == '    3'
assert "%05i" % 3 == '00003'
assert "%+05i" % 3 == '+0003'

assert "%5u" % 3 == '    3'
assert "%5u" % 3.3 == '    3'
assert "%5.2u" % 3 == '   03'
assert "%+5u" % 3 == '   +3'
assert "%-5u" % 3 == '3    '
assert "%#5u" % 3 == '    3'
assert "%05u" % 3 == '00003'
assert "%+05u" % 3 == '+0003'

assert "%f" % 5 == "5.000000"
assert "%5.f" % 50000 == "50000"
assert "%f" % float('inf') == 'inf'
assert "%F" % float('inf') == 'INF'
assert "%f" % float('nan') == 'nan'
assert "%10.5F" % float('nan') == '       NAN'
assert "%#.0f" % 5 == '5.'
assert "%.0f" % 5 == '5'
assert "%+-015.5f" % -32.1 == "-32.10000      "
assert "% f" % -5325.35 == '-5325.350000'

assert "%o" % 10 == '12'
assert "%#o" % -10 == '-0o12'
assert "%# o" % -10 == '-0o12'
assert "%05o" % -15 == '-0017'

assert "%7.5x" % 7 == '  00007'
assert "%x" % 11 == 'b'
assert "% x" % 11 == ' b'
assert "%+x" % 11 == '+b'
assert "%X" % -11 == '-B'
assert "%#5X" % -11 == ' -0XB'
assert "%# X" % 8 == ' 0X8'
assert "%05x" % -15 == '-000f'

assert "%e" % 1 == '1.000000e+00'
assert "%E" % -0.271 == '-2.710000E-01'
assert "%15.4e" % 3.1415 == '     3.1415e+00'
assert "%e" % 900000000000 == '9.000000e+11'

assert "%g" % 5 == "5"
assert "%g" % 100 == '100'
assert "%.2g" % 100 == '1e+02'
assert "%.2G" % 0.00005 == "5E-05"
assert "%07.2g" % 100 == '001e+02'
assert "%#.1g" % 100 == '1.e+02'
assert "%#.g" % 100 == '1.e+02'
assert "%.1g" % 100 == '1e+02'
assert "%#.4g" % 100 == '100.0'
assert "%g" % 55.5 == '55.5'
assert "%.3g" % 14 == '14'

assert "%c" % "h" == 'h'
assert "%c" % 39 == "'"
assert '%c' % 936 == 'Ψ'
try:
    "%c" % "hello"
except TypeError as err:
    assert str(err) == "%c requires int or char"
else:
    raise Exception("Did not raise error")

assert '''%s %s %.2f %.3g %7.5E %1.1x %#o %s''' % ("hi", 5, 851.532, 14,
          -3381, -851, 99, "to you") == 'hi 5 851.53 14 -3.38100E+03 -353 0o143 to you'
assert ("%(hi)s" % {"hi": "bye"}) == "bye"

try:
    "%(boo" % {}
except ValueError as err:
    assert str(err) == "incomplete format key"
else:
    raise Exception("Did not raise error")

# issue 260
c = 3-5j
assert 'real part is {0.real}, imaginary part is {0.imag}.'.format(c) == \
    "real part is 3.0, imaginary part is -5.0."
assert '{0:{fill}{align}16}'.format("hello", fill=0, align=">") == \
    "00000000000hello"
assert "I have {{}} bananas.".format() == "I have {} bananas."
assert "I have {{}} bananas.".format(2) == "I have {} bananas."
assert "I have {{}} and {} bananas.".format(2) == "I have {} and 2 bananas."
assert "I have {!r} bananas.".format("\\yellow") == \
    r"I have '\\yellow' bananas."
assert "I have {!a} bananas.".format("\\yellow") == \
    r"I have '\\yellow' bananas."
assert "I have {!a} bananas.".format("42₵") == r"I have '42\u20b5' bananas."
assert "I have {:*<10} bananas.".format(42.5) == "I have 42.5****** bananas."
assert "I have {:*<10} bananas.".format(42) == "I have 42******** bananas."
assert "I have {:*^10} bananas.".format(42) == "I have ****42**** bananas."
assert "I have {:*^10} bananas.".format(42.5) == "I have ***42.5*** bananas."
assert "I have {:*=10} bananas.".format(-42) == "I have -*******42 bananas."
assert "I have {:*=10} bananas.".format(-42.5) == "I have -*****42.5 bananas."
assert "I have {:>10} bananas.".format(42) == "I have         42 bananas."
assert "I have {:10} bananas.".format(42) == "I have         42 bananas."
assert "I have {:10} bananas.".format(42.5) == "I have       42.5 bananas."
assert "I have {:,} bananas.".format(42000) == "I have 42,000 bananas."
assert "I have {:,} bananas.".format(42000.0) == "I have 42,000.0 bananas."
assert "I have {:c} bananas.".format(42) == "I have * bananas."

# other examples from Python docs
assert "int: {0:d};  hex: {0:x};  oct: {0:o};  bin: {0:b}".format(42) == \
    'int: 42;  hex: 2a;  oct: 52;  bin: 101010'
assert "int: {0:d};  hex: {0:#x};  oct: {0:#o};  bin: {0:#b}".format(42) == \
    'int: 42;  hex: 0x2a;  oct: 0o52;  bin: 0b101010'

points = 19
total = 22
assert 'Correct answers: {:.2%}'.format(points/total) == \
    'Correct answers: 86.36%'

results = []
for align, text in zip('<^>', ['left', 'center', 'right']):
    results.append('{0:{fill}{align}16}'.format(text, fill=align, align=align))

assert results == ['left<<<<<<<<<<<<',
    '^^^^^center^^^^^',
    '>>>>>>>>>>>right']

octets = [192, 168, 0, 1]
x = '{:02X}{:02X}{:02X}{:02X}'.format(*octets)
assert x == 'C0A80001'
assert int(x, 16) == 3232235521

width = 5
results = []
for num in range(5,12):
    line = []
    for base in 'dXob':
        line.append('{0:{width}{base}}'.format(num, base=base, width=width))
    results.append(' '.join(line))
assert results ==  ['    5     5     5   101',
'    6     6     6   110',
'    7     7     7   111',
'    8     8    10  1000',
'    9     9    11  1001',
'   10     A    12  1010',
'   11     B    13  1011']

# issue 303
assert "{0:.{1}f}".format(1.123, 1) == "1.1"

# issue 421
assert "{:.0f}".format(2.1) == "2"
assert "{:.0f}".format(-2.1) == "-2"

# issue 529
x = [-644475]
assert "{:,}".format(int(x[0])) == "-644,475"

# issue 823
x = 5
s = "Distance {}km".format(x)
assert s == "Distance 5km"

x = 5.1
s = "Distance {}km".format(x)
assert s == "Distance 5.1km"

# issue 1071
assert format(123.456, "^-09.3f") == "0123.4560"

# issue 1396
assert '|{0:.4}|'.format("Hello") == "|Hell|"

# issue 1624
assert "{:016X}".format(2**52) == '0010000000000000'
assert "{:016X}".format(2**53) == '0020000000000000'
assert "{:016X}".format((2**64)-1) == 'FFFFFFFFFFFFFFFF'

# issue 2184
from tester import assert_raises

assert_raises(TypeError, '%s %s %s'.__mod__, ["foo", "bar", "baz"])

# str() and repr() keep combining and astral characters as they are
class Name(str):
    pass

for s in ('é', '😀a', '😀é'):
    assert str(s) == s and s.__str__() == s
    assert len(Name(s)) == len(s) and Name(s) == s
    assert repr(s) == "'" + s + "'" and len(repr(s)) == len(s) + 2

# PR 3298
assert format("abc", "08") == "abc00000"
assert "{:06}".format("é") == "é00000"
assert format("ab", "0>5") == "000ab"
assert format("ab", "0^6") == "00ab00"

# printf-style: large and small numbers
assert "%d" % 1e22 == "10000000000000000000000"
assert "%d" % 5e-324 == "0"
assert "%+d" % 2 ** 64 == "+18446744073709551616"
assert "%e" % 2 ** 64 == "1.844674e+19"
assert "%.0f" % 2 ** 64 == "18446744073709551616"
assert "%e" % 1e100 == "1.000000e+100"
assert "%g" % 1e100 == "1e+100"
assert "%g" % 1e-7 == "1e-07"
assert "%G" % 5e-324 == "4.94066E-324"
assert "%.25f" % 0.1 == "0.1000000000000000055511151"
assert "%.0e" % 2.5 == "2e+00" # round half to even
assert "%.1e" % 9.96 == "1.0e+01"
assert "%.3g" % 999.9 == "1e+03"
assert "%f" % True == "1.000000"

# printf-style: flags, width and precision
assert "%+g" % 1.5 == "+1.5"
assert "% g" % 1.5 == " 1.5"
assert "%08.2f" % -1.5 == "-0001.50"
assert "%#.3g" % 1 == "1.00"
assert "%+o" % 10 == "+12"
assert "%#08x" % -255 == "-0x000ff"
assert "%5c|%-5c|" % ("x", "y") == "    x|y    |"
assert "%.3s|%.2r|%.0a|" % ("abcdef", "abc", 1) == "abc|'a||"
assert "%*d|%*d|%.*f" % (5, 1, -5, 2, 1, 3.14) == "    1|2    |3.1"

assert_raises(TypeError, "%o".__mod__, 1.5,
    msg="%o format: an integer is required, not float")
assert_raises(TypeError, "%(a)s".__mod__, (1,),
    msg="format requires a mapping")
assert_raises(TypeError, "%*d".__mod__, ("a", 1), msg="* wants int")
assert_raises(OverflowError, "%c".__mod__, -1,
    msg="%c arg not in range(0x110000)")
assert_raises(OverflowError, "%d".__mod__, float("inf"),
    msg="cannot convert float infinity to integer")

print("passed all tests...")