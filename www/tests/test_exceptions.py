import io
import traceback
import re
import sys

from tester import assert_raises

src = """def f():
  f()

f()"""

expected = """  File "<string>", line 4, in <module>
  File "<string>", line 2, in f
  File "<string>", line 2, in f
  File "<string>", line 2, in f"""

try:
    exec(src)
except RecursionError as exc:
    out = io.StringIO()
    traceback.print_exc(file=out)
    trace = out.getvalue()
    assert expected in trace
    assert re.search(r"[Previous line repeated \d+ more times]", trace)
    assert "RecursionError: maximum recursion depth exceeded" in trace

# a stack overflow taken for a RecursionError writes nothing on the console
from browser import window

said = []
log = window.console.log
window.console.log = lambda *args: said.append(args)
deep = []
for _ in range(100000):
    deep = [deep]
try:
    repr(deep)
except RecursionError:
    pass
finally:
    window.console.log = log
assert said == []

# the name of "except ... as" is unbound when the handler ends, however it ends
try:
    raise ValueError("x")
except ValueError as handled:
    pass
assert "handled" not in globals()

def unbound_after_handler():
    try:
        raise ValueError("y")
    except ValueError as caught:
        pass
    try:
        caught
    except NameError:
        return "unbound"
    return "still bound"

assert unbound_after_handler() == "unbound"

def returned_from_handler():
    try:
        raise ValueError("z")
    except ValueError as caught:
        return type(caught).__name__

assert returned_from_handler() == "ValueError"

try:
    raise ValueError("w")
except ValueError as deleted:
    del deleted
assert "deleted" not in globals()

try:
    raise ExceptionGroup("g", [ValueError(1)])
except* ValueError as group:
    pass
assert "group" not in globals()

src = """x = 0

def f():
    global x
    x += 1
    if x < 10:
        f()
    1 / 0
f()"""

expected = """  File "<string>", line 9, in <module>
  File "<string>", line 7, in f
  File "<string>", line 7, in f
  File "<string>", line 7, in f
  [Previous line repeated 6 more times]
  File "<string>", line 8, in f
ZeroDivisionError: division by zero"""

try:
    exec(src)
except ZeroDivisionError as exc:
    out = io.StringIO()
    traceback.print_exc(file=out)
    trace = out.getvalue()
    assert expected in trace

# PEP 654 (Exception Groups and except*)

assert_raises(TypeError,
    ExceptionGroup,
    'issues',
    [ValueError('bad value'), BaseException('base')],
    msg = 'Cannot nest BaseExceptions in an ExceptionGroup')

e = BaseExceptionGroup('issues',
        [ValueError('bad value'), TypeError('bad type')])
assert type(e) is ExceptionGroup

source = "def myfunc():\n error"
code = compile(source, 'foo.py', 'exec')
exec(code)
expected = """File "foo.py", line 2, in myfunc"""

try:
    myfunc()
except NameError as exc:
    import traceback
    import io
    out = io.StringIO()
    traceback.print_exc(file=out)
    assert expected in out.getvalue()


import io

eg = BaseExceptionGroup(
    "one",
    [
        BaseException(1),
        ExceptionGroup(
            "two",
             [TypeError(2), ValueError(3)]
        ),
        ExceptionGroup(
             "three",
              [OSError(4)]
        )
    ]
)

def normalize(multiline):
    """Set line ends to \n"""
    multiline = multiline.replace('\r\n', '\n')
    multiline = multiline.replace('\r', '\n')
    return multiline

import traceback

out = io.StringIO()
traceback.print_exception(eg, file=out)
expected = normalize("""  | BaseExceptionGroup: one (3 sub-exceptions)
  +-+---------------- 1 ----------------
    | BaseException: 1
    +---------------- 2 ----------------
    | ExceptionGroup: two (2 sub-exceptions)
    +-+---------------- 1 ----------------
      | TypeError: 2
      +---------------- 2 ----------------
      | ValueError: 3
      +------------------------------------
    +---------------- 3 ----------------
    | ExceptionGroup: three (1 sub-exception)
    +-+---------------- 1 ----------------
      | OSError: 4
      +------------------------------------
""")
got = normalize(out.getvalue())

assert got == expected

type_errors = eg.subgroup(lambda e: isinstance(e, TypeError))
out = io.StringIO()
expected = normalize("""  | ExceptionGroup: one (1 sub-exception)
  +-+---------------- 1 ----------------
    | ExceptionGroup: two (1 sub-exception)
    +-+---------------- 1 ----------------
      | TypeError: 2
      +------------------------------------
""")
traceback.print_exception(type_errors, file=out)
assert normalize(out.getvalue()) == expected

type_errors, rest = eg.split(lambda e: isinstance(e, TypeError))
out = io.StringIO()
expected = normalize("""  | ExceptionGroup: one (1 sub-exception)
  +-+---------------- 1 ----------------
    | ExceptionGroup: two (1 sub-exception)
    +-+---------------- 1 ----------------
      | TypeError: 2
      +------------------------------------
""")
traceback.print_exception(type_errors, file=out)
assert normalize(out.getvalue()) == expected

out = io.StringIO()
expected = normalize("""  | BaseExceptionGroup: one (3 sub-exceptions)
  +-+---------------- 1 ----------------
    | BaseException: 1
    +---------------- 2 ----------------
    | ExceptionGroup: two (1 sub-exception)
    +-+---------------- 1 ----------------
      | ValueError: 3
      +------------------------------------
    +---------------- 3 ----------------
    | ExceptionGroup: three (1 sub-exception)
    +-+---------------- 1 ----------------
      | OSError: 4
      +------------------------------------
""")
traceback.print_exception(rest, file=out)
assert normalize(out.getvalue()) == expected

def f(src):
    s = []
    try:
        exec(src)
    except * TypeError:
        ...
    except* ValueError as e:
        ...
    except*  (ZeroDivisionError, FileNotFoundError) as e:
        s.append('zero')
    else:
        s.append('no exception')
    finally:
        s.append('end')
    return s

assert f("1 / 0") == ['zero', 'end']
assert f("x = 0") == ['no exception', 'end']

def make_group():
    return ExceptionGroup("g", [ValueError(1), TypeError(2),
        ExceptionGroup("h", [KeyError(3), ValueError(4)])])

# a handler runs once, with the group of the exceptions it matches
trace = []
try:
    raise make_group()
except* ValueError as e:
    trace.append(repr(e))
except* OSError as e:
    trace.append(repr(e))
except* (TypeError, KeyError) as e:
    trace.append(repr(sys.exception()))
assert trace == [
    "ExceptionGroup('g', [ValueError(1), ExceptionGroup('h', [ValueError(4)])])",
    "ExceptionGroup('g', [TypeError(2), ExceptionGroup('h', [KeyError(3)])])"
    ], trace

# an exception that is not a group is wrapped only if a handler matches it
try:
    raise ValueError(1)
except* ValueError as e:
    assert repr(e) == "ExceptionGroup('', (ValueError(1),))", repr(e)

def raised(src):
    try:
        exec(src)
    except BaseException as exc:
        return repr(exc)

assert raised("""try:
    raise ValueError(1)
except* TypeError:
    pass""") == "ValueError(1)"

# what no handler matches is raised after the last one
assert raised("""try:
    raise make_group()
except* ValueError:
    pass""") == \
    "ExceptionGroup('g', [TypeError(2), ExceptionGroup('h', [KeyError(3)])])"

# "raise" in a handler: same structure as the original group
assert raised("""try:
    raise make_group()
except* ValueError:
    raise
except* TypeError:
    pass""") == ("ExceptionGroup('g', [ValueError(1), " +
        "ExceptionGroup('h', [KeyError(3), ValueError(4)])])")

# an exception raised by a handler doesn't prevent the next ones from running
trace = []
assert raised("""try:
    raise make_group()
except* ValueError:
    raise OSError(5)
except* TypeError:
    trace.append('type')""") == ("ExceptionGroup('', [OSError(5), " +
        "ExceptionGroup('g', [ExceptionGroup('h', [KeyError(3)])])])")
assert trace == ['type']
assert raised("""try:
    raise make_group()
except* Exception:
    raise OSError(5)""") == "OSError(5)"

# a context hidden by "from None" is still hidden
try:
    try:
        1 / 0
    except ZeroDivisionError:
        try:
            raise make_group() from None
        except* ValueError:
            raise
except ExceptionGroup as exc:
    assert exc.__suppress_context__

# invalid types
assert raised("""try:
    raise make_group()
except* 5:
    pass""") == ("TypeError('catching classes that do not inherit from " +
        "BaseException is not allowed')")
assert raised("""try:
    raise make_group()
except* ExceptionGroup:
    pass""") == ("TypeError('catching ExceptionGroup with except* is not " +
        "allowed. Use except instead.')")

# in the "finally" block, the current exception is the one that propagates
trace = []
raised("""try:
    raise make_group()
except* (ValueError, KeyError):
    pass
finally:
    trace.append(repr(sys.exception()))""")
assert trace == ["ExceptionGroup('g', [TypeError(2)])"], trace

# the exception being handled is restored
try:
    raise ValueError(1)
except ValueError as exc:
    try:
        raise make_group()
    except* Exception:
        pass
    assert sys.exception() is exc
    try:
        try:
            raise make_group()
        except* ValueError:
            pass
    except* Exception:
        pass
    assert sys.exception() is exc

# a handler can't be left by break, continue or return
msg = "'break', 'continue' and 'return' cannot appear in an except* block"
for body in ["break", "continue", "return", "for y in z: return"]:
    try:
        compile(f"""def f():
    for x in y:
        try:
            pass
        except* ValueError:
            {body}""", "", "exec")
        raise AssertionError(f"should have raised SyntaxError: {body}")
    except SyntaxError as exc:
        assert exc.msg == msg, exc.msg

def f():
    res = []
    try:
        raise make_group()
    except* Exception:
        for i in range(5):
            if i == 1:
                continue
            if i == 3:
                break
            res.append(i)
        def g():
            return 'g'
        res.append(g())
    return res

assert f() == [0, 2, 'g']

# continue and break in the "try" block skip the "else" block
trace = []
for i in range(4):
    try:
        if i == 1:
            continue
        if i == 3:
            break
    except* ValueError:
        pass
    else:
        trace.append(i)
    finally:
        trace.append('end')
assert trace == [0, 'end', 'end', 2, 'end', 'end'], trace

# split() and subgroup() with types
class MyGroup(ExceptionGroup):
    def derive(self, excs):
        return MyGroup(self.message, excs)

eg = MyGroup("eg", [ValueError(1), MyGroup("nested", [TypeError(2)])])
eg.add_note("note")
match, rest = eg.split(TypeError)
assert type(match) is MyGroup
assert repr(match) == "MyGroup('eg', [MyGroup('nested', [TypeError(2)])])"
assert repr(rest) == "MyGroup('eg', [ValueError(1)])"
match.add_note("other")
assert match.__notes__ == ["note", "other"]
assert rest.__notes__ == eg.__notes__ == ["note"]
assert eg.subgroup((ValueError, TypeError)) is not eg
assert eg.subgroup(MyGroup) is eg
assert eg.subgroup(KeyError) is None

class SplitGroup(ExceptionGroup):
    def split(self, condition):
        return (ExceptionGroup("match", [ValueError(1)]),
                ExceptionGroup("rest", [KeyError(2)]))

try:
    try:
        raise SplitGroup("eg", [ValueError(1), TypeError(2)])
    except* ValueError:
        pass
except ExceptionGroup as exc:
    assert repr(exc) == "ExceptionGroup('rest', [KeyError(2)])", repr(exc)

assert_raises(TypeError, eg.split, 5)
assert_raises(TypeError, eg.subgroup, (ValueError, int))

# building a group doesn't change the list of exceptions into a tuple
excs = [ValueError(1)]
BaseExceptionGroup("eg", excs)
assert type(excs) is list

# PEP 678 : Enriching Exceptions with Notes
try:
    1 / 0
except ZeroDivisionError as exc:
    assert_raises(AttributeError, getattr, exc, '__notes__')
    exc.add_note('zero')
    assert exc.__notes__ == ['zero']

# issue 2092
out = io.StringIO()

x = 4
lineno = sys._getframe().f_lineno
try:
    for i in range(3.5):
        pass
except TypeError as exc:
    traceback.print_exc(file=out)
    message = out.getvalue()
    assert f'line {lineno + 2}' in message

# issue 2530
assert IOError is OSError
assert WindowsError is OSError
assert EnvironmentError is OSError

ioerror = IOError()
assert type(ioerror) is OSError

# issue 2540
import exception_traces

# issue 2582
a = {'key': 1}
try:
  a['missing']
except KeyError as e:
  assert str(e) == "'missing'"

# issue 2940 - an exception member that was never set reads as None
assert NameError("boom").name is None
assert AttributeError("nope").name is None
assert AttributeError("nope").obj is None
assert StopIteration().value is None
assert StopIteration(5).value == 5
# a failed lookup still sets it
try:
    undefined_name_2940
except NameError as exc:
    assert exc.name == "undefined_name_2940"
# so the traceback module no longer fails on "name in sys.stdlib_module_names"
try:
    raise NameError("boom")
except NameError:
    assert "NameError: boom" in traceback.format_exc()
# and unittest can record the error, instead of reporting a successful run
import unittest

class Test2940(unittest.TestCase):
    def test_raises_name_error(self):
        raise NameError("boom")

result_2940 = unittest.TestResult()
unittest.TestLoader().loadTestsFromTestCase(Test2940).run(result_2940)
assert len(result_2940.errors) == 1
assert not result_2940.wasSuccessful()

# PR 3092
assert UnicodeEncodeError('utf-8', 'a', 0, 1, 'r').args == \
  ('utf-8', 'a', 0, 1, 'r')

# issue reported in PR 2958
import warnings
with warnings.catch_warnings(record=True) as w:
    warnings.simplefilter('ignore')
    warnings.warn('nope')
assert len(w) == 0

# the name of an "except ... as" clause is unbound after the handler, even
# when a local of that name was bound before the try statement
def shadowed():
    err = "before"
    try:
        raise ValueError("gone")
    except ValueError as err:
        pass
    try:
        return err
    except UnboundLocalError:
        return "unbound"

assert shadowed() == "unbound"

def rebound():
    err = None
    try:
        raise ValueError("gone")
    except ValueError as err:
        pass
    err = "again"
    return err

assert rebound() == "again"

# the "else" block is run only if the end of the "try" block is reached, not
# if it is left by continue or break
def loop():
    trace = []
    for i in range(4):
        try:
            if i == 1:
                continue
            if i == 3:
                break
        except ValueError:
            pass
        else:
            trace.append(i)
    return trace

assert loop() == [0, 2], loop()

def loop_finally():
    trace = []
    for i in range(4):
        try:
            if i == 1:
                continue
            if i == 3:
                break
        except ValueError:
            pass
        else:
            trace.append(i)
        finally:
            trace.append('end')
    return trace

assert loop_finally() == [0, 'end', 'end', 2, 'end', 'end'], loop_finally()

def loop_return():
    trace = []
    def f():
        for i in range(2):
            try:
                if i == 1:
                    return trace
            except ValueError:
                pass
            else:
                trace.append(i)
    return f()

assert loop_return() == [0], loop_return()

def loop_generator():
    for i in range(3):
        try:
            if (yield i):
                continue
        except ValueError:
            yield 'except'
        else:
            yield 'else'

gen = loop_generator()
assert [next(gen), gen.send(True), gen.send(False), next(gen),
    gen.throw(ValueError)] == [0, 1, 'else', 2, 'except']

print('all tests passed...')