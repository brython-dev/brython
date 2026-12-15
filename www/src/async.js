;(function($B) {

"use strict";

var _b_ = $B.builtins

var coroutine = $B.coroutine


/* coroutine start */
coroutine.tp_repr = function(self) {
    if (self.$func.$function_infos) {
        return "<coroutine " + self.$func.$function_infos[$B.func_attrs.name] + ">"
    } else {
        return "<coroutine object>"
    }
}

$B.coroutine.tp_finalize = function(self) {

}

$B.coroutine.am_await = function(self) {
    return {
        [$B.OB_TYPE]: $B.coroutine_wrapper,
        coroutine: self,
        state: 'created'
    }
}

var coroutine_funcs = $B.coroutine.tp_funcs = {}

coroutine_funcs.__class_getitem__ = function(self) {

}

coroutine_funcs.__name___get = function(self) {

}

coroutine_funcs.__name___set = function(self) {

}

coroutine_funcs.__qualname___get = function(self) {

}

coroutine_funcs.__qualname___set = function(self) {

}

coroutine_funcs.__sizeof__ = function(self) {
    $B.meth_noargs("coroutine.__sizeof__", arguments)
    return _b_.NotImplemented
}

coroutine_funcs.close = function(self) {
    $B.meth_noargs("coroutine.close", arguments)
    self.$sent = true // avoids RuntimeWarning
    unawaited.unregister(self)
}

coroutine_funcs.cr_await_get = function(self) {

}

coroutine_funcs.cr_await_set = function(self) {

}

coroutine_funcs.cr_code_get = function(self) {

}

coroutine_funcs.cr_code_set = function(self) {

}

coroutine_funcs.cr_frame_get = function(self) {

}

coroutine_funcs.cr_frame_set = function(self) {

}

coroutine_funcs.cr_running_get = function(self) {

}

coroutine_funcs.cr_running_set = function(self) {

}

coroutine_funcs.cr_suspended_get = function(self) {

}

coroutine_funcs.cr_suspended_set = function(self) {

}

coroutine_funcs.send = function(self) {
    self.$sent = true
    unawaited.unregister(self)
    if (! $B.$isinstance(self, coroutine)) {
        var msg = "object is not a coroutine"
        if(typeof self == "function" && self.$function_infos &&
                self.$function_infos[$B.func_attrs.flags] & 128){
            msg += '. Maybe you forgot to call the async function ?'
        }
        $B.RAISE(_b_.TypeError, msg)
    }
    var res = self.$func.apply(null, self.$args)
    // restore frames after resolution
    res.then(function() {
        if (self.$frame_obj) {
            $B.frame_obj = self.$frame_obj
        }
    }).
        catch(function(err) {
            if (err.$frame_obj) {
                $B.frame_obj = err.$frame_obj
            }
        })
    return res
}

coroutine_funcs.throw = function(self) {

}

$B.coroutine.tp_methods = ["send", "throw", "close", "__sizeof__"]

$B.coroutine.classmethods = ["__class_getitem__"]

$B.coroutine.tp_members = [
    ["cr_origin", $B.TYPES.OBJECT, "cr_origin_or_finalizer", 1]
]

$B.coroutine.tp_getset = [
    "__name__", "__qualname__", "cr_await", "cr_running", "cr_frame",
    "cr_code", "cr_suspended"
]

$B.set_func_names(coroutine, "builtins")

// What a coroutine's __await__ returns: an iterator that yields the coroutine
// once, for the code running it to await, and returns the result it is sent
// back
var coroutine_wrapper = $B.coroutine_wrapper

coroutine_wrapper.tp_iter = function(self) {
    return self
}

coroutine_wrapper.tp_iternext = function*(self) {
    yield coroutine_wrapper.tp_funcs.send(self, _b_.None)
}

var coroutine_wrapper_funcs = coroutine_wrapper.tp_funcs = {}

coroutine_wrapper_funcs.send = function(self, value) {
    switch (self.state) {
        case 'created':
            if (value !== _b_.None) {
                $B.RAISE(_b_.TypeError,
                    "can't send non-None value to a just-started coroutine")
            }
            self.state = 'yielded'
            return self.coroutine
        case 'yielded':
            self.state = 'done'
            $B.RAISE(_b_.StopIteration, value)
    }
    $B.RAISE(_b_.RuntimeError, 'cannot reuse already awaited coroutine')
}

coroutine_wrapper_funcs.throw = function(self, exc) {
    if (self.state == 'created') {
        coroutine_funcs.close(self.coroutine)
    }
    self.state = 'done'
    throw $B.is_type(exc) ? $B.$call(exc) : exc
}

coroutine_wrapper_funcs.close = function(self) {
    if (self.state == 'created') {
        coroutine_funcs.close(self.coroutine)
    }
    self.state = 'done'
    return _b_.None
}

coroutine_wrapper.tp_methods = ["send", "throw", "close"]

$B.set_func_names(coroutine_wrapper, "builtins")

// A coroutine reclaimed before it started was never awaited. The warning keeps
// its name and its frame without the locals, which may hold the coroutine.
var unawaited = new FinalizationRegistry(function(created) {
    var current = $B.frame_obj
    $B.frame_obj = {frame: created.frame, prev: null, count: 1}
    try {
        var message = $B.EXC(_b_.RuntimeWarning,
            `coroutine '${created.name}' was never awaited`)
        message.lineno = created.frame.$lineno
        $B.module_getattr($B.imported._warnings, 'warn')(message)
    } finally {
        $B.frame_obj = current
    }
})

// Only the coroutines not started when the current turn ends are watched.
var made = []

function watch_unstarted() {
    for (var i = 0; i < made.length; i += 2) {
        var coro = made[i]
        if (! coro.$sent) {
            var frame = Object.assign([], made[i + 1])
            frame[1] = {}
            unawaited.register(coro, {
                name: coro.$func.$function_infos[$B.func_attrs.__name__],
                frame
            }, coro)
        }
    }
    made = []
}

$B.make_async = func => {
    if (func.$is_genfunc) {
        return func
    }
    var f = function() {
        var args = arguments
        var res = {
            [$B.OB_TYPE]: coroutine,
            $args: args,
            $func: func
        }
        if ($B.frame_obj !== null) {
            var frame = $B.frame_obj.frame
            res.$lineno = frame.$lineno
            if (made.length == 0) {
                queueMicrotask(watch_unstarted)
            }
            made.push(res, frame)
        }
        return res
    }
    f.$function_infos = func.$function_infos
    f.$is_func = true
    f.$is_async = true
    f.$args_parser = func.$args_parser
    f[$B.OB_TYPE] = $B.function
    f.__annotate__ = func.__annotate__
    $B.init_dict(f)
    return f
}

// "x = await coro" is translated into "x = await $B.promise(coro)"

$B.promise = function(obj) {
    if ($B.exact_type(obj, coroutine)) {
        // store current frames stack, to be able to restore it when the
        // promise resolves
        obj.$frame_obj = $B.frame_obj
        return coroutine.tp_funcs.send(obj)
    }
    if (typeof obj == "function") {
        return obj()
    }
    // check if obj is an instance of Promise or supports the Thenable interface
    if (obj instanceof Promise || typeof obj.then == "function") {
        // store current frames stack, to be able to restore it when the
        // promise resolves
        obj.frame_obj = $B.frame_obj
        return obj.then(function(x) {
            $B.frame_obj = obj.frame_obj
            return $B.jsobj2pyobj(x)
        }).catch(function(err) {
            $B.frame_obj = obj.frame_obj
            throw $B.exception(err)
        })
    }
    var awaitable = $B.$getattr(obj, '__await__', null)
    if (awaitable !== null) {
        // must be an iterator
        awaitable = $B.$call(awaitable)
        var next_method = $B.$getattr(awaitable, '__next__', null)
        if (next_method === null) {
            $B.RAISE(_b_.TypeError, '__await__() returned non-iterator' +
                ` of type '${$B.class_name(awaitable)}'`)
        }
        return run_await(awaitable, next_method)
    }
    $B.RAISE(_b_.TypeError, `object ${$B.class_name(obj)} ` +
        `can't be used in 'await' expression`)
}

// The iterator __await__ returns, run as the event loop runs it: each value
// it yields awaited and its result sent back, None a turn of the loop, what
// awaiting a value raised thrown in where it was yielded; the value of the
// StopIteration that ends it is the result of the await
async function run_await(iterator, next_method) {
    var frame_obj = $B.frame_obj,
        step = () => $B.$call(next_method)
    while (true) {
        try {
            var yielded = step()
        } catch (err) {
            $B.frame_obj = frame_obj
            if ($B.is_exc(err, [_b_.StopIteration])) {
                return err.value
            }
            throw err
        }
        try {
            var sent = yielded === _b_.None ? await _b_.None :
                    await $B.promise(yielded)
            step = sent === _b_.None ? () => $B.$call(next_method) :
                () => $B.$call($B.$getattr(iterator, 'send'), sent)
        } catch (err) {
            var thrown = $B.exception(err),
                throw_method = $B.$getattr(iterator, 'throw', null)
            if (throw_method === null) {
                $B.frame_obj = frame_obj
                throw thrown
            }
            step = () => $B.$call(throw_method, thrown)
        }
        $B.frame_obj = frame_obj
    }
}

})(__BRYTHON__);
