"use strict";
(function($B) {

// Implementation of generators

var _b_ = $B.builtins

// Class used for "return" inside a generator function
var $GeneratorReturn = {}
$B.generator_return = function(value) {
    return {
        [$B.OB_TYPE]: $GeneratorReturn,
        value: value
    }
}

$B.generator = $B.make_builtin_class("generator")
$B.generator.$factory = function(func, name) {
    // func is a Javascript generator, created by "function* "
    // name is the optional generator name (eg "zip" in
    // py_builtin_functions.js)
    var res = function() {
        var gen = func.apply(null, arguments)
        gen.$name = name || 'generator'
        gen.$func = func
        gen.$has_run = false
        return {
            [$B.OB_TYPE]: $B.generator,
            js_gen: gen
        }
    }
    res.$infos = func.$infos
    res.$is_genfunc = true
    res.$name = name
    return res
}


// A generator expression compiled to a function that returns its next
// result, {done, value}, instead of a Javascript generator (ast_to_js.js)
$B.generator.$iterator = function(next, name) {
    var finished = false
    var js_gen = {
        next() {
            if (finished) {
                return {done: true, value: undefined}
            }
            try {
                var res = next()
            } catch (err) {
                finished = true
                throw err
            }
            if (res.done) {
                finished = true
            }
            return res
        },
        throw(err) {
            finished = true
            throw err
        },
        return(value) {
            finished = true
            return {done: true, value}
        }
    }
    js_gen.$name = name
    js_gen.$has_run = false
    return {
        [$B.OB_TYPE]: $B.generator,
        js_gen
    }
}

/* generator start */
$B.generator.tp_repr = function(self) {
    var name = self.js_gen.$name || 'generator'
    if (self.js_gen.$func && self.js_gen.$func.$infos) {
        name = self.js_gen.$func.$infos.__qualname__
    }
    return `<generator object ${name}>`
}

$B.generator.tp_iter = function(self) {
    return self
}

$B.generator.tp_iternext = function*(self){
    while (true) {
        yield $B.generator.tp_funcs.send(self, _b_.None)
    }
}

// Used by $B.make_js_iterator, for "for" loops, tuple(), list() etc.: the
// generator is resumed directly, and its end is not a StopIteration
$B.generator[$B.FAST_ITER] = function(self, set_lineno, frame, lineno, inum) {
    return {
        [Symbol.iterator]() {
            return this
        },
        next() {
            set_lineno(frame, lineno)
            try {
                var res = resume(self, _b_.None)
            } catch (err) {
                if ($B.is_exc(err, [_b_.StopIteration])) {
                    return {done: true, value: null}
                }
                if (inum) {
                    $B.set_inum(inum)
                }
                throw err
            }
            return res.done ? {done: true, value: null} : res
        }
    }
}

$B.generator.tp_finalize = function(self) {

}

var generator_funcs = $B.generator.tp_funcs = {}

generator_funcs.__class_getitem__ = function() {
    return $B.$class_getitem.apply(null, arguments)
}

generator_funcs.__name___get = function(self) {
    return self.js_gen.$name
}

generator_funcs.__name___set = function(self, value) {
    self.js_gen.$name = value
}

generator_funcs.__qualname___get = function(self) {
    return self.js_gen.$name
}

generator_funcs.__qualname___set = function(self, value) {
    self.js_jen.$name = value
}

generator_funcs.__sizeof__ = function(self) {
    $B.meth_noargs('generator.__sizeof__', arguments)
    return _b_.NotImplemented
}

generator_funcs.close = function(self) {
    $B.meth_noargs('generator.close', arguments)
    var save_frame_obj = $B.frame_obj
    if (self.$frame) {
        $B.frame_obj = $B.push_frame(self.$frame)
    }
    try {
        $B.generator.tp_funcs.throw(self, $B.EXC(_b_.GeneratorExit))
    } catch (err) {
        if (! $B.is_exc(err, [_b_.GeneratorExit, _b_.StopIteration])) {
            $B.frame_obj = save_frame_obj
            $B.RAISE(_b_.RuntimeError, "generator ignored GeneratorExit")
        }
    }
    $B.frame_obj = save_frame_obj
}

generator_funcs.gi_code_get = function(self) {

}

generator_funcs.gi_code_set = function(self) {

}

generator_funcs.gi_frame_get = function(self) {

}

generator_funcs.gi_frame_set = function(self) {

}

generator_funcs.gi_running_get = function(self) {

}

generator_funcs.gi_running_set = function(self) {

}

generator_funcs.gi_suspended_get = function(self) {

}

generator_funcs.gi_suspended_set = function(self) {

}

generator_funcs.gi_yieldfrom_get = function(self) {

}

generator_funcs.gi_yieldfrom_set = function(self) {

}

// Resumes the generator: the result of the Javascript generator, done with
// the value of StopIteration once the generator has returned
function resume(self, value) {
    // Set attribute $has_run. It is used in py_utils.js/$B.leave_frame()
    // to decide if a generator with "yield" inside context managers must
    // be applied method .return()
    var gen = self.js_gen
    gen.$has_run = true
    if (gen.$finished) {
        return {done: true, value}
    }
    if (gen.gi_running === true) {
        $B.RAISE(_b_.ValueError, "generator already executing")
    }
    gen.gi_running = true
    // save frames before resuming the generator
    var save_frame_obj = $B.frame_obj
    // put generator frame on top of stack
    // generator expressions don't have $frame
    if (self.$frame) {
        $B.frame_obj = $B.push_frame(self.$frame)
    }
    try {
        var res = gen.next(value)
    } catch (err) {
        gen.$finished = true
        $B.frame_obj = save_frame_obj
        throw err
    }
    // Call leave_frame to handle context managers
    if ($B.frame_obj !== null && $B.frame_obj.frame === self.$frame) {
        $B.leave_frame()
    }
    // restore stack
    $B.frame_obj = save_frame_obj
    if (res.value && res.value[$B.OB_TYPE] === $GeneratorReturn) {
        gen.$finished = true
        return {done: true, value: res.value.value}
    }
    gen.gi_running = false
    return res
}

generator_funcs.send = function(self, value) {
    var res = resume(self, value)
    if (res.done) {
        $B.RAISE(_b_.StopIteration, res.value)
    }
    return res.value
}

generator_funcs.throw = function(self) {
    var $ = $B.args('throw', 4,
                    {self: null, type: null, value: null, traceback: null},
                    arguments,
                    {value: _b_.None, traceback: _b_.None})
    var self = $.self,
        type = $.type,
        value = $.value,
        traceback = $.traceback
    var gen = self.js_gen,
        exc = type
    if ($B.is_type(exc)) {
        if (! _b_.issubclass(type, _b_.BaseException)) {
            $B.RAISE(_b_.TypeError, "exception value must be an " +
                "instance of BaseException")
        } else if (value === undefined || value === _b_.None) {
            exc = $B.$call(exc)
        } else if ($B.$isinstance(value, type)) {
            exc = value
        }
    } else {
        if (value === _b_.None) {
            value = exc
        } else {
            exc = $B.$call(exc, value)
        }
    }
    if (traceback !== _b_.None) {
        exc.$traceback = traceback
    }
    var save_frame_obj = $B.frame_obj
    if (self.$frame) {
        $B.frame_obj = $B.push_frame(self.$frame)
    }
    var res = gen.throw(exc)
    $B.frame_obj = save_frame_obj
    if (res.done) {
        $B.RAISE(_b_.StopIteration, res.value)
    }
    return res.value
}

$B.generator.tp_methods = ["send", "throw", "close", "__sizeof__"]

$B.generator.classmethods = ["__class_getitem__"]

$B.generator.tp_getset = [
    "__name__", "__qualname__", "gi_yieldfrom", "gi_running", "gi_frame",
    "gi_suspended", "gi_code"
]

/* generator end */

$B.set_func_names($B.generator, "builtins")

$B.async_generator = $B.make_builtin_class("async_generator")

$B.async_generator.$factory = function(func) {
    var f = function() {
        var gen = func.apply(null, arguments)
        var res = Object.create(null)
        res[$B.OB_TYPE] = $B.async_generator
        res.js_gen = gen
        res.ag_running = false
        return res
    }
    return f
}

/* async_generator start */
$B.async_generator.tp_repr = function(self) {
    var name = self.js_gen.$name || 'generator'
    if (self.js_gen.$func && self.js_gen.$func.$infos) {
        name = self.js_gen.$func.$infos.__qualname__
    }
    return `<async generator object ${name}>`
}

$B.async_generator.tp_finalize = function(self) {

}

$B.async_generator.am_aiter = function(self) {
    return self
}

$B.async_generator.am_anext = function(self) {
    return $B.async_generator.tp_funcs.asend(self, _b_.None)
}

var async_generator_funcs = $B.async_generator.tp_funcs = {}

async_generator_funcs.__class_getitem__ = function() {
    return $B.class_getitem.apply(null, arguments)
}

async_generator_funcs.__name___get = function(self) {
    return self.js_gen.$name
}

async_generator_funcs.__name___set = function(self, value) {
    self.js_gen.$name = value
}

async_generator_funcs.__qualname___get = function(self) {
    return self.js_gen.$name
}

async_generator_funcs.__qualname___set = function(self, value) {
    self.js_gen.$name = value
}

async_generator_funcs.__sizeof__ = function(self) {
    $B.meth_noargs('async_generator.__sizeof__', arguments)
    $B.RAISE(_b_.NotImplementedError)
}

async_generator_funcs.aclose = async function(self) {
    $B.meth_noargs('async_generator.aclose', arguments)
    var gen = self.js_gen
    if (gen.$closing) {
        $B.RAISE(_b_.RuntimeError,
            "aclose(): asynchronous generator is already running")
    }
    if (gen.$finished) {
        return _b_.None
    }
    gen.$finished = true
    // not ag_running: asend() leaves that set when it raises
    // StopAsyncIteration for an exhausted generator, so it cannot be tested
    // here
    gen.$closing = true
    var save_frame_obj = $B.frame_obj
    if (self.$frame) {
        $B.frame_obj = $B.push_frame(self.$frame)
    }
    var res
    try {
        // Throw GeneratorExit in, as CPython does, so that the generator's
        // "except GeneratorExit" clauses and the __aexit__ of any context
        // manager it is suspended inside run. Javascript's return() would run
        // the finally blocks and skip both.
        res = await gen.throw($B.$call(_b_.GeneratorExit))
    } catch (err) {
        if ($B.is_exc(err, [_b_.GeneratorExit, _b_.StopAsyncIteration])) {
            // the generator let GeneratorExit propagate, or returned
            return _b_.None
        }
        throw err
    } finally {
        gen.$closing = false
        $B.frame_obj = save_frame_obj
    }
    if (! res.done) {
        $B.RAISE(_b_.RuntimeError, "async generator ignored GeneratorExit")
    }
    return _b_.None
}

async_generator_funcs.ag_await_get = function(self) {
    $B.RAISE(_b_.NotImplementedError)
}

async_generator_funcs.ag_await_set = _b_.None

async_generator_funcs.ag_code_get = function(self) {
    $B.RAISE(_b_.NotImplementedError)
}

async_generator_funcs.ag_code_set = _b_.None

async_generator_funcs.ag_frame_get = function(self) {
    return self.$frame
}

async_generator_funcs.ag_frame_set = _b_.None

async_generator_funcs.ag_suspended_get = function(self) {
    $B.RAISE(_b_.NotImplementedError)
}

async_generator_funcs.ag_suspended_set = _b_.None

async_generator_funcs.asend = async function(self, value) {
    var gen = self.js_gen
    if (gen.$finished) {
        $B.RAISE(_b_.StopAsyncIteration, value)
    }
    if (gen.ag_running === true) {
        $B.RAISE(_b_.ValueError, "generator already executing")
    }
    gen.ag_running = true
    // save frames before resuming the generator
    var save_frame_obj = $B.frame_obj
    // put generator frame on top of stack
    // generator expressions don't have $frame
    if (self.$frame) {
        $B.frame_obj = $B.push_frame(self.$frame)
    }
    try {
        var res = await gen.next(value)
    } catch (err) {
        gen.$finished = true
        $B.frame_obj = save_frame_obj
        throw err
    }
    // Call leave_frame to handle context managers
    if ($B.frame_obj !== null && $B.frame_obj.frame === self.$frame) {
        $B.leave_frame()
    }
    // restore stack
    $B.frame_obj = save_frame_obj
    if (res.done) {
        $B.RAISE(_b_.StopAsyncIteration, value)
    }
    if ($B.exact_type(res.value, $GeneratorReturn)) {
        gen.$finished = true
        $B.RAISE(_b_.StopAsyncIteration, res.value.value)
    }
    gen.ag_running = false
    return res.value
}

async_generator_funcs.athrow = async function(self, type, value, traceback) {
    var gen = self.js_gen,
        exc = type

    if ($B.is_type(exc)) {
        if (! _b_.issubclass(type, _b_.BaseException)) {
            $B.RAISE(_b_.TypeError, "exception value must be an " +
                "instance of BaseException")
        } else if (value === undefined) {
            value = $B.$call(exc)
        }
    } else {
        if (value === undefined) {
            value = exc
        } else {
            exc = $B.$call(exc, value)
        }
    }
    if (traceback !== undefined) {
        exc.$traceback = traceback
    }
    var save_frame_obj = $B.frame_obj
    if (self.$frame) {
        $B.frame_obj = $B.push_frame(self.$frame)
    }
    await gen.throw(value)
    $B.frame_obj = save_frame_obj
}

$B.async_generator.tp_methods = ["asend", "athrow", "aclose", "__sizeof__"]

$B.async_generator.classmethods = ["__class_getitem__"]

$B.async_generator.tp_members = [
    ["ag_running", $B.TYPES.BOOL, "ag_running", 1]
]

$B.async_generator.tp_getset = [
    "__name__", "__qualname__", "ag_await", "ag_frame", "ag_code", "ag_suspended"
]

/* async_generator end */


$B.set_func_names($B.async_generator, "builtins")

})(__BRYTHON__);
