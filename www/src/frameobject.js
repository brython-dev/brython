"use strict";
(function($B) {

let _b_ = $B.builtins

// class of frame objects
let frame = $B.frame

/* frame */
$B.frame.tp_repr = function(self) {
    return '<frame object, file ' + self.__file__ +
        ', line ' + self.$lineno + ', code ' +
        frame.tp_funcs.f_code_get(self).co_name + '>'
}

var frame_funcs = $B.frame.tp_funcs = {}

frame_funcs.__sizeof__ = function(self) {
    $B.meth_noargs('frame.__sizeof__', arguments)
}

frame_funcs.clear = function(self) {
    $B.meth_noargs('frame.clear', arguments)
}

frame_funcs.f_back_get = function(self) {
    // search self in $B.frame_obj
    var frame_obj = $B.frame_obj
    while (frame_obj !== null) {
        if (frame_obj.frame === self) {
            break
        }
        frame_obj = frame_obj.prev
    }
    if (frame_obj.prev !== null) {
        return frame_obj.prev.frame
    }
    return _b_.None
}

frame_funcs.f_back_set = _b_.None

frame_funcs.f_builtins_get = function(self) {
    let res
    if (self[3].hasOwnProperty('__builtins__')) {
        res = self[3].__builtins__
    } else {
        res = $B.obj_dict(_b_)
    }
    return res
}

frame_funcs.f_builtins_set = _b_.None

frame_funcs.f_code_get = function(self) {
    var res
    var positions = [[0, 0, 0, 0]] // fake value
    if (self[4]) {
        res = $B.$getattr(self[4], '__code__')
        positions = self.positions ?? positions
    } else if (self.f_code) {
        // set in comprehensions
        res = self.f_code
    } else {
        var infos = {
            co_name: (self[0] == self[2] ? '<module>' : self[0]),
            co_filename: self.__file__,
            co_varnames: $B.fast_tuple([]),
            co_firstlineno: 1
        }
        infos.co_qualname = infos.co_name // XXX
        res = {
            [$B.OB_TYPE]: $B.code
        }
        $B.init_dict(res)
        for (var attr in infos) {
            res[attr] = infos[attr]
        }
        positions = self.positions ?? positions
    }
    res[$B.OB_TYPE] = $B.code
    positions = positions.map($B.decode_position)
    var co_positions = () => $B.$list(positions)
    co_positions[$B.OB_TYPE] = $B.function
    res.co_positions = co_positions
    return res
}

frame_funcs.f_code_set = _b_.None

frame_funcs.f_generator_get = function(self) {

}

frame_funcs.f_generator_set = _b_.None

frame_funcs.f_globals_get = function(self) {
    if (self.f_globals) {
        return self.f_globals
    } else if (self.f_locals && self[1] == self[3]) {
        return self.f_globals = self.f_locals
    } else {
        return self.f_globals = $B.obj_dict(self[3])
    }
}

frame_funcs.f_globals_set = _b_.None

frame_funcs.f_lasti_get = function(self) {
    return 0
}

frame_funcs.f_lasti_set = _b_.None

frame_funcs.f_lineno_get = function(self) {
    return self.$lineno
}

frame_funcs.f_lineno_set = function(self, value) {
    $B.RAISE(_b_.ValueError, 'f_lineno can only be set in a trace function')
}

frame_funcs.f_locals_get = function(self) {
    // If locals and globals are the same, f_locals and f_globals
    // are the same object
    if (self.f_locals) {
        return self.f_locals
    } else if (self.f_globals && self[1] == self[3]) {
        return self.f_locals = self.f_globals
    } else {
        return self.f_locals = $B.obj_dict(self[1])
    }
}

frame_funcs.f_locals_set = _b_.None

frame_funcs.f_trace_get = function(self) {
    return self.$f_trace
}

frame_funcs.f_trace_opcodes_get = function(self) {

}

frame_funcs.f_trace_opcodes_set = _b_.None

frame_funcs.f_trace_set = function(self, value) {
    self.$f_trace = value
}

$B.frame.tp_methods = ["clear", "__sizeof__"]

$B.frame.tp_members = [
    ["f_trace_lines", $B.TYPES.BOOL, "f_trace_lines", 0]
]

$B.frame.tp_getset = [
    "f_back", "f_locals", "f_lineno", "f_trace", "f_lasti", "f_globals",
    "f_builtins", "f_code", "f_trace_opcodes", "f_generator"
]


$B.set_func_names(frame, "builtins")
$B._frame = frame // used in builtin_modules.js

$B.make_f_code = function(frame, varnames) {
    // create attribute f_code of generator expressions frame
    frame.f_code = {
        [$B.OB_TYPE]: $B.code
    }
    $B.init_dict(frame.f_code)
    Object.assign(frame.f_code,
        {
            co_argcount: 1,
            co_firstlineno: frame.$lineno,
            co_name: "<genexpr>",
            co_filename: frame.__file__,
            co_flags: 115,
            co_freevars: $B.fast_tuple([]),
            co_kwonlyargcount: 0,
            co_posonlyargount: 0,
            co_qualname: "genexpr",
            co_varnames: $B.fast_tuple(['.0'].concat(varnames))
        }
    )
}

$B.restore_frame_obj = function(frame_obj, locals) {
    $B.frame_obj = frame_obj
    $B.frame_obj.frame[1] = locals
}

var make_frames_stack = $B.make_frames_stack = function(frame_obj) {
    var stack = []
    while (frame_obj !== null) {
        stack[stack.length] = frame_obj.frame
        frame_obj = frame_obj.prev
    }
    stack.reverse()
    return stack
}

$B.enter_frame = function(frame, __file__, lineno) {
    // Enter execution frame
    var count = $B.frame_obj === null ? 0 : $B.frame_obj.count
    if (count > $B.recursion_limit) {
        var exc = $B.EXC(_b_.RecursionError, "maximum recursion depth exceeded")
        $B.set_exc(exc, frame)
        throw exc
    }
    frame[$B.OB_TYPE] = $B.frame
    frame.__file__ = __file__
    frame.$lineno = lineno
    frame.$f_trace = _b_.None

    $B.frame_obj = {
        prev: $B.frame_obj,
        frame,
        count: count + 1
    }
    if ($B.tracefunc !== _b_.None) {
        if(frame[4] === $B.tracefunc ||
                ($B.tracefunc.$infos && frame[4] &&
                 frame[4] === $B.tracefunc.$infos.__func__)){
            // to avoid recursion, don't run the trace function inside itself
            $B.tracefunc.$frame_id = frame[0]
            frame.$f_trace = _b_.None
            return
        } else {
            // also to avoid recursion, don't run the trace function in the
            // frame "below" it (ie in functions that the trace function
            // calls)
            var frame_obj = $B.frame_obj
            while (frame_obj !== null) {
                if (frame_obj.frame[0] == $B.tracefunc.$frame_id) {
                    frame.$f_trace = _b_.None
                    return
                }
                frame_obj = frame_obj.prev
            }
            try {
                var res = $B.tracefunc(frame, 'call', _b_.None)
                var frame_obj = $B.frame_obj
                while (frame_obj !== null) {
                    if (frame_obj.frame[4] == res) {
                        return _b_.None
                    }
                    frame_obj = frame_obj.prev
                }
                frame.$f_trace = res
                return
            } catch (err) {
                $B.set_exc(err, frame)
                $B.frame_obj = $B.frame_obj.prev
                err.$in_trace_func = true
                throw err
            }
        }
    }
}

$B.trace_exception = function() {
    var frame = $B.frame_obj.frame
    if (frame[0] == $B.tracefunc.$current_frame_id) {
        return _b_.None
    }
    var trace_func = frame.$f_trace,
        exc = frame.$current_exception
    return trace_func(frame, 'exception', $B.fast_tuple([
        $B.get_class(exc), exc, $B.traceback.$factory(exc)]))
}

$B.trace_line = function() {
    var frame = $B.frame_obj.frame
    if (frame[0] == $B.tracefunc.$current_frame_id) {
        return _b_.None
    }
    var trace_func = frame.$f_trace
    if (trace_func === undefined) {
        console.log('trace line, frame', frame)
    }
    return trace_func(frame, 'line', _b_.None)
}

$B.trace_return = function(value) {
    var frame = $B.frame_obj.frame,
        trace_func = frame.$f_trace
    if (frame[0] == $B.tracefunc.$current_frame_id) {
        // don't call trace func when returning from the frame where
        // sys.settrace was called
        return _b_.None
    }
    trace_func(frame, 'return', value)
}

$B.leave_frame = function(arg) {
    // Leave execution frame
    if ($B.frame_obj === null) {
        return
    }

    // When leaving a module, arg is set as an object of the form
    // {$locals, value: _b_.None}
    if (arg && arg.value !== undefined && $B.tracefunc !== _b_.None) {
        if ($B.frame_obj.frame.$f_trace === undefined) {
            $B.frame_obj.frame.$f_trace = $B.tracefunc
        }
        if ($B.frame_obj.frame.$f_trace !== _b_.None) {
            $B.trace_return(arg.value)
        }
    }
    if ($B.frame_obj === undefined) {
        throw Error('no frame_obj')
    }
    var frame = $B.frame_obj.frame
    $B.frame_obj = $B.frame_obj.prev
    // For generators in locals, if their execution frame has context
    // managers, close them. In standard Python this happens when the
    // generator is garbage-collected.
    // Frames that are liable to have generators are marked with attribute
    // $has_generators
    if (frame.$has_generators) {
        for (var key in frame[1]) {
            if (frame[1][key] && $B.get_class(frame[1][key]) === $B.generator) {
                var gen = frame[1][key]
                if (gen.$frame === undefined) {
                    continue
                }
                var ctx_managers = gen.$frame[1].$context_managers
                if (ctx_managers) {
                    for (var cm of ctx_managers) {
                        $B.$call($B.$getattr(cm, '__exit__'),
                            _b_.None, _b_.None, _b_.None)
                    }
                }
            }
        }
    }
    if (frame.$current_exception) {
        delete frame.$current_exception
    }
    return _b_.None
}

$B.trace_return_and_leave = function(frame, return_value) {
    if (frame.$f_trace !== _b_.None) {
        $B.trace_return(return_value)
    }
    $B.leave_frame()
    return return_value
}

$B.push_frame = function(frame) {
    var count = $B.frame_obj === null ? 0 : $B.frame_obj.count
    return {
        prev: $B.frame_obj,
        frame,
        count: count + 1
    }
}

})(__BRYTHON__)