"use strict";
;(function($B) {

var _b_ = $B.builtins,
    _window = globalThis,
    isWebWorker = ('undefined' !== typeof WorkerGlobalScope) &&
            ("function" === typeof importScripts) &&
            (navigator instanceof WorkerNavigator)

$B.make_js_iterator_no_trace = function(iterator) {
    if (Array.isArray(iterator)) {
        if ([_b_.list, _b_.tuple].includes($B.iterator[$B.OB_TYPE])) {
            return iterator[Symbol.iterator]()
        } else if (! iterator[$B.OB_TYPE]) {
            return iterator.map($B.jsobj2pyobj)[Symbol.iterator]()
        }
    }
    // a subclass of list or tuple may define __iter__
    return $B.make_js_iterator(iterator, $B.NULL)
}

$B.clip_index = function(state, low, high) {
    // the position an iterator's __setstate__ is given, an integer silently
    // brought between low and high
    if (! $B.is_int(state)) {
        $B.RAISE(_b_.TypeError, "an integer is required")
    }
    var index = $B.PyNumber_Index(state)
    return index < low ? low : index > high ? high : index
}

$B.make_js_iterator = function(iterable, frame, lineno, inum) {
    // return a Javascript iterator usable in a loop
    // "for (item of $B.make_js_iterator(...)) {"
    var set_lineno = $B.set_lineno
    if (frame === undefined) {
        if (! $B.frame_obj) {
            set_lineno = function() {
                // does nothing
            }
        } else {
            frame = $B.frame_obj.frame
            lineno = frame.$lineno
        }
    } else if (frame === $B.NULL) {
        // passed when the loop doesn't set lineno, for instance in
        // min(iterator)
        set_lineno = () => null
    }

    var cls = $B.get_class(iterable)
    if (Object.hasOwn(cls, $B.FAST_ITER)) {
        return cls[$B.FAST_ITER](iterable, set_lineno, frame, lineno, inum)
    }

    var it = $B.$iter(iterable)
    var test = false // $B.get_class(iterator) === $B.js_array //.tp_name == 'FlagBoundary'
    if (test) {
        console.log('make js iterator', it)
    }

    // next_func is initialized as undefined; set_lineno() must be called
    // before it is initialized from the iterator

    var next_func = $B.$getattr($B.get_class(it), '__next__', null)
    if (test) {
        console.log('next_func', next_func)
    }

    if (next_func !== null) {
        // the __next__ of a builtin iterator: its tp_iternext walked
        // without a StopIteration at the end of the loop
        var native = next_func.$iternext_of
        return {
            [Symbol.iterator](){
                return this
            },
            next(){
                set_lineno(frame, lineno)
                try {
                    if (native !== undefined) {
                        var res = native.tp_iternext(it).next()
                        return res.done ? {done: true, value: null} : res
                    }
                    var value = $B.$call(next_func, it)
                    return {done: false, value}
                } catch (err) {
                    if ($B.is_exc(err, [_b_.StopIteration])) {
                        return {done: true, value: null}
                    }
                    if (inum) {
                        $B.set_inum(inum)
                    }
                    throw err
                }
            }
        }
    }
}

$B.unpacker = function(obj, nb_targets, has_starred) {
    // Used in unpacking target of a "for" loop if it is a tuple or list
    // For "[a, b] = t", nb_targets is 2, has_starred is false
    // For "[a, *b, c]", nb_targets is 1 (a), has_starred is true (*b),
    // nb_after_starred is 1 (c)
    var inum_rank = 3
    if (has_starred) {
        var nb_after_starred = arguments[3]
        inum_rank++
    }
    var inum = arguments[inum_rank]
    let it
    try {
        it = $B.make_js_iterator(obj)
    } catch(err) {
        $B.set_inum(inum)
        $B.RAISE(_b_.TypeError,
            `cannot unpack non-iterable ${$B.class_name(obj)} object`
        )
    }
    var t = Array.from(it),
        right_length = t.length,
        left_length = has_starred ? nb_targets - 1 : nb_targets

    if((! has_starred && (right_length < nb_targets)) ||
            (has_starred && (right_length < nb_targets - 1))){
        $B.set_inum(inum)
        var exc = $B.EXC(_b_.ValueError, `not enough values to unpack ` +
            `(expected ${has_starred ? 'at least ' : ''}` +
            `${left_length}, got ${right_length})`)
        throw exc
    }
    if ((! has_starred) && right_length > left_length) {
        var exc = $B.EXC(_b_.ValueError, "too many values to unpack " +
            `(expected ${left_length}, got ${right_length})`)
        throw exc
    }
    t.index = -1
    t.read_one = function() {
        t.index++
        return t[t.index]
    }
    t.read_rest = function() {
        // For the starred item: read the correct number of items in the
        // right-hand side iterator
        t.index++
        var res = t.slice(t.index, t.length - nb_after_starred)
        t.index = t.length - nb_after_starred - 1
        return $B.$list(res)
    }
    return t
}

$B.nb_set_lineno_type = 0

$B.set_lineno = function(frame, lineno, type) {
    frame.$lineno = lineno
    if (frame.$f_trace !== _b_.None) {
        $B.trace_line()
    }
    if (type) {
        $B.nb_set_lineno_type++
        frame[type] = frame[type] || {}
        frame[type][lineno] = true
    }
    return true
}

// A loop compiled while browser.timer.set_loop_timeout() is set calls this
// every 100 turns: past the timeout, in seconds, it raises LoopInterrupt. The
// time counted is the time the page has been frozen: from the first check,
// until the event loop runs again, so that a loop which awaits or yields
// gives the page back and is never interrupted
var loop_frozen_since

$B.loop_timeout_check = function(timeout) {
    var now = performance.now()
    if (loop_frozen_since === undefined) {
        loop_frozen_since = now
        setTimeout($B.loop_timeout_reset, 0)
    } else if (now - loop_frozen_since > timeout * 1000) {
        loop_frozen_since = undefined
        $B.RAISE($B.loop_interrupt(), 'loop running for more than ' +
            `${timeout} second${timeout == 1 ? '' : 's'}`)
    }
}

// Once the event loop runs again; and after input(), whose wait for the user
// is not the loop's
$B.loop_timeout_reset = function() {
    loop_frozen_since = undefined
}

// LoopInterrupt of module browser.timer, a BaseException as KeyboardInterrupt
// is, so that "except Exception" lets it through; made once, by type()
var loop_interrupt

$B.loop_interrupt = function() {
    if (loop_interrupt === undefined) {
        var ns = $B.empty_dict()
        _b_.dict.$setitem(ns, '__module__', 'browser.timer')
        loop_interrupt = $B.$call(_b_.type, 'LoopInterrupt',
            $B.fast_tuple([_b_.BaseException]), ns)
    }
    return loop_interrupt
}

$B.get_method_class = function(method, ns, qualname, refs) {
    // Used to set the cell __class__ in a method. ns is the namespace
    // and qualname is the qualified name of the class
    // Generally, for qualname = "A.B", the result is just ns.A.B
    // In some cases, ns.A might not yet be defined (cf. issue #1740).
    // In this case, a fake class is returned with the same qualname.
    var klass = ns
    if (method.$function_infos && method.$function_infos[$B.func_attrs.method_class]) {
        return method.$function_infos[$B.func_attrs.method_class]
    }
    for (var ref of refs) {
        if (klass[ref] === undefined) {
            var cls = $B.make_type(qualname)
            $B.finalize_type(cls)
            return cls
        }
        klass = klass[ref]
    }
    return klass
}


// warning
$B.warn = function(klass, message, filename, token) {
    var warning = $B.EXC(klass, message)
    if (filename === undefined && $B.frame_obj) {
        filename = $B.frame_obj.frame.__file__
    }
    if (filename) {
        $B.set_to_dict(warning, 'filename', filename)
    }
    if (klass === _b_.SyntaxWarning) {
        let line = token.line ?? _b_.None
        $B.assign_dict(warning,
            {
                lineno: token.lineno,
                offset: token.col_offset,
                end_lineno: token.end_lineno,
                end_offset: token.end_coloffset,
                text: line
            }
        )
        warning.args = $B.fast_tuple([message])
    }
    $B.$call($B.module_getattr($B.imported._warnings, 'warn'), warning)
}

// assert
$B.assert = function(test, msg, inum) {
    if (! $B.$bool(test)) {
        var exc = $B.EXC(_b_.AssertionError, msg)
        $B.set_inum(inum)
        throw exc
    }
}

// get item
function index_error(obj) {
    var type = typeof obj == "string" ? "string" : "list"
    return $B.EXC(_b_.IndexError, type + " index out of range")
}

$B.$getitem = function(obj, item, inum) {
    try {
        return $B.$getitem1(obj, item)
    } catch (err) {
        $B.set_inum(inum)
        throw err
    }
}

$B.$getitem1 = function(obj, item) {
    var is_list = Array.isArray(obj) && $B.get_class(obj) === _b_.list,
        is_dict = $B.get_class(obj) === _b_.dict && ! obj[$B.JSOBJ]
    if (typeof item == "number") {
        if (is_list || typeof obj == "string") {
            item = item >=0 ? item : obj.length + item
            if (obj[item] !== undefined) {
                return obj[item]
            } else {
                throw index_error(obj)
            }
        }
    } else if (item?.valueOf && typeof item.valueOf() == "string" && is_dict) {
        return _b_.dict.$getitem(obj, item)
    }

    // PEP 560
    if ($B.is_type(obj)) {
        // the metaclass __getitem__ comes first, as in PyObject_GetItem
        var meta_gi = $B.search_in_mro($B.get_class(obj), "__getitem__", $B.NULL)
        if (meta_gi !== $B.NULL) {
            return $B.$call(meta_gi, obj, item)
        }
        if (obj === _b_.type) {
            return $B.$class_getitem(obj, item)
        }
        var class_gi = $B.type_getattribute(obj, "__class_getitem__", $B.NULL)
        if (class_gi !== $B.NULL) {
            return $B.$call(class_gi, item)
        } else {
            var qualname = $B.$getattr(obj, '__qualname__')
            $B.RAISE(_b_.TypeError,
                `type '${qualname}' is not subscriptable`
            )
        }
    }

    if (is_list) {
        return $B.list_getitem(obj, item)
    }
    if (is_dict) {
        return _b_.dict.$getitem(obj, item)
    }

    var gi = $B.search_in_mro($B.get_class(obj), "__getitem__", $B.NULL)
    if (gi !== $B.NULL) {
        return $B.call_special(gi, obj, item)
    }

    var exc = $B.EXC(_b_.TypeError, "'" + $B.class_name(obj) +
        "' object is not subscriptable")
    throw exc
}

$B.getitem_slice = function(obj, slice, inum) {
    try {
        var res
        var klass = $B.get_class(obj)
        if (Array.isArray(obj) && klass === _b_.list) {
            res = _b_.list.$getitem_slice(obj, slice)
        } else if (typeof obj == "string") {
            res = _b_.str.mp_subscript(obj, slice)
        } else {
            res = $B.$getitem1(obj, slice)
        }
        return res
    } catch (err) {
        $B.set_inum(inum)
        throw err
    }
}

$B.$setitem = function(obj, item, value, inum) {
    var klass = $B.get_class(obj)
    if (Object.hasOwn(klass, 'mp_ass_subscript')) {
        try {
            return klass.mp_ass_subscript(obj, item, value)
        } catch (err) {
            $B.set_inum(inum)
            throw err
        }
    }
    if (klass === _b_.dict) {
        _b_.dict.$setitem(obj, item, value)
        return
    } else if (klass === _b_.list) {
        try {
            return _b_.list.$setitem(obj, item, value)
        } catch (err) {
            if ($B.is_exc(err, [_b_.IndexError])) {
                $B.set_inum(inum)
            }
            throw err
        }
    }
    var setitem = $B.search_in_mro(klass, "__setitem__", $B.NULL)
    if (setitem === $B.NULL) {
        $B.set_inum(inum)
        $B.RAISE(_b_.TypeError, "'" + $B.class_name(obj) +
            "' object does not support item assignment")
    }
    return $B.$call(setitem, obj, item, value)
}

$B.set_inum = function(inum) {
    if (inum !== undefined && $B.frame_obj) {
        $B.frame_obj.frame.inum = inum
    }
}

// item deletion
$B.$delitem = function(obj, item, inum) {
    var klass = $B.get_class(obj)
    if(Array.isArray(obj) && klass === _b_.list &&
            typeof item == "number" &&
            !$B.is_tuple(obj)){
        if (item < 0) {
            item += obj.length
        }
        if (obj[item] === undefined) {
            $B.set_inum(inum)
            $B.RAISE(_b_.IndexError, "list deletion index out of range")
        }
        obj.splice(item, 1)
        return
    } else if (klass === _b_.dict) {
        if (obj.$is_namespace) {
            // Deleting a name from a namespace should trigger a NameError in
            // the next references to the name. Cf issue #2423.
            var as_jsobj = $B.dict_as_jsobj(obj)
            Object.defineProperty(as_jsobj, item,
                {
                    get(){
                        throw $B.name_error(item)
                    },
                    set(value){
                        // resetting a value in the namespace: redefine the
                        // property
                        Object.defineProperty(as_jsobj, item, {value})
                        return _b_.None
                    }
                }
            )
        } else {
            try {
                $B.dict_delitem(obj, item)
            } catch (err) {
                if ($B.is_exc(err, [_b_.KeyError])) {
                    $B.set_inum(inum)
                }
                throw err
            }
        }
        return
    } else if (klass === _b_.list) {
        try {
            return $B.list_delitem(obj, item)
        } catch (err) {
            if ($B.is_exc(err, [_b_.IndexError])) {
                $B.set_inum(inum)
            }
            throw err
        }
    }
    // Symmetric with $setitem (which checks `klass.mp_ass_subscript`
    // first). C-style types declare the sq_ass_item / mp_ass_subscript
    // slot but don't install __delitem__ wrappers; CPython delegates
    // del-by-item via the same slot (NULL value = delete). Without these
    // direct-slot checks, `del a[i]` raised TypeError on every such type.
    if (Object.hasOwn(klass, 'mp_ass_subscript')) {
        try {
            return klass.mp_ass_subscript(obj, item, $B.NULL)
        } catch (err) {
            $B.set_inum(inum)
            throw err
        }
    }
    if (Object.hasOwn(klass, 'sq_ass_item')) {
        try {
            return klass.sq_ass_item(obj, item, $B.NULL)
        } catch (err) {
            $B.set_inum(inum)
            throw err
        }
    }
    var delitem = $B.search_in_mro(klass, "__delitem__", $B.NULL)
    if (delitem === $B.NULL) {
        $B.RAISE(_b_.TypeError, "'" + $B.class_name(obj) +
            "' object doesn't support item deletion")
    }
    return $B.$call(delitem, obj, item)
}


$B.delete_for_reassign = function(name, namespace) {
    // same as $B.$delete, but doesn't raise an exception if the name has been
    // previously removed from the namespace by an explicit "del"
    if (namespace.$is_namespace) {
        return $B.$delitem(namespace, name)
    }
    if (Object.hasOwn(namespace, name)) {
        try {
            var value = namespace[name]
        } catch (err) {
            // name might have already been removed from the namespace by an
            // explicit del (eg del globals()[name]) and name has become an
            // accessor whose 'get' method raises a NameError
            return
        }
        // search slot tp_dealloc
        // defined for memoryview: calls release(), which decrements buffer
        // exports
        var klass = $B.get_class(value)
        var del_method = $B.search_slot(klass, 'tp_dealloc', $B.NULL)
        if (del_method !== $B.NULL) {
            $B.$call(del_method, value)
        }
    }
    delete namespace[name]
}


function num_result_type(x, y) {
    var is_int,
        is_float,
        x_num,
        y_num
    if (typeof x == "number") {
        x_num = x
        if (typeof y == "number") {
            is_int = true
            y_num = y
        } else if ($B.get_class(y) === _b_.float) {
            is_float = true
            y_num = y.value
        }
    } else if ($B.get_class(x) === _b_.float) {
        x_num = x.value
        if (typeof y == "number") {
            y_num = y
            is_float = true
        } else if ($B.get_class(y) === _b_.float) {
            is_float = true
            y_num = y.value
        }
    }
    return {is_int, is_float, x: x_num, y: y_num}
}

$B.augm_assign = function(left, op, right) {
    var res_type = num_result_type(left, right)
    if (res_type.is_int || res_type.is_float) {
        var z
        switch (op) {
            case '+=':
                z = res_type.x + res_type.y
                break
            case '-=':
                z = res_type.x - res_type.y
                break
            case '*=':
                z = res_type.x * res_type.y
                break
            case '/=':
                if (res_type.y == 0) {
                    $B.RAISE(_b_.ZeroDivisionError, "division by zero")
                }
                return $B.fast_float(res_type.x / res_type.y)
        }
        if (z) {
            if (res_type.is_int && Number.isSafeInteger(z)) {
                return z
            } else if (res_type.res_is_float) {
                return $B.fast_float(z)
            }
        }
    } else if (op == '*=') {
        if (typeof left == "number" && typeof right == "string") {
            return left <= 0 ? '' : right.repeat(left)
        } else if (typeof left == "string" && typeof right == "number") {
            return right <= 0 ? '' : left.repeat(right)
        }
    } else if (op == '+=') {
        if (typeof left == "string" && typeof right == "string") {
            return left + right
        }
    }
    // augmented assignment
    var op1 = op.substr(0, op.length - 1),
        method = $B.op2method.augmented_assigns[op],
        augm_func = $B.$getattr($B.get_class(left), '__' + method + '__',
            $B.NULL)
    // an in-place method that returns NotImplemented does not end the
    // dispatch: CPython falls back to the binary operation, which is how
    // `s |= other` works on a frozenset (a NEW frozenset from __or__)
    if (augm_func !== $B.NULL) {
        var res = $B.$call(augm_func, left, right)
        if (res !== _b_.NotImplemented) {
            return res
        }
    }
    var method1 = $B.op2method.operations[op1]
    if (method1 === undefined) {
        method1 = $B.op2method.binary[op1]
    }
    // the fallback still blames the augmented operator, as CPython does
    try {
        return $B.rich_op(`__${method1}__`, left, right)
    } catch (err) {
        if ($B.$isinstance(err, _b_.TypeError)) {
            $B.RAISE(_b_.TypeError, `unsupported operand type(s)` +
                ` for ${op}: '${$B.class_name(left)}' ` +
                `and '${$B.class_name(right)}'`)
        }
        throw err
    }
}

$B.$is = function(a, b) {
    // Used for Python "is". In most cases it's the same as Javascript ===,
    // Cf. issue 669
    switch (typeof a) {
        case "null":
        case "undefined":
        case "string":
        case "number":
        case "boolean":
            return a === b
    }
    if (a === b) {
        return true
    }
    if ($B.get_class(a) === _b_.float && $B.get_class(b) === _b_.float) {
        // two NaN objects are not identical, but two boxes of the same
        // value are: floats are not interned here
        if (isNaN(a.value) || isNaN(b.value)) {
            // a NaN equals nothing, so only the same object is itself
            return a === b
        }
        return a.value == b.value
    } else if($B.is_bytes(a) && _b_.bytes.mp_length(a) == 0 &&
        $B.is_bytes(b) && _b_.bytes.mp_length(b) == 0) {
            // pretend that empty bytes is a singleton
            return true
    }
    return a === b
}

$B.is_or_equals = function(x, y) {
    // used to test membership in lists, sets, dicts
    return $B.$is(x, y) || $B.rich_comp('__eq__', x, y)
}

$B.member_func = function(obj) {
    var klass = $B.get_class(obj),
        contains = $B.$getattr(klass, "__contains__", null)
    // use __contains__ if defined
    if (contains !== null) {
        return function() {
            return $B.$call(contains, obj, ...arguments)
        }
    }
    try {
        // use iteration if possible
        var iterator = $B.make_js_iterator(obj)
        return function(key) {
            try {
                for (var item of iterator) {
                    if ($B.is_or_equals(key, item)) {
                        return true
                    }
                }
                return false
            } catch (err) {
                return false
            }
        }
    } catch (err) {
        // use __getitem__ if defined
        var getitem = $B.$getattr(klass, '__getitem__', null)
        if (getitem !== null) {
            return function(key) {
                var i = -1
                while (true) {
                    i++
                    try {
                        var item = getitem(obj, i)
                        if ($B.is_or_equals(key, item)) {
                            return true
                        }
                    } catch (err) {
                        if ($B.$is_exc(err, [_b_.StopIteration])) {
                            return false
                        }
                        throw err
                    }
                }
            }
        } else {
            $B.RAISE(_b_.TypeError, 'argument of type ' +
                `'${$B.class_name(obj)}' is not iterable`)
        }
    }
}

$B.$is_member = function(item, _set) {
    var klass = $B.get_class(_set)
    // a builtin container: its slot, which no class can override
    if ($B.is_builtin_type(klass) && typeof klass.sq_contains == 'function') {
        return klass.sq_contains(_set, item)
    }
    var contains = $B.$getattr(klass, '__contains__', $B.NULL)
    if (contains === $B.NULL) {
        let it
        try {
            it = $B.make_js_iterator(_set)
        } catch(err) {
            $B.RAISE(_b_.TypeError,
                `argument of type '${$B.class_name(_set)}' ` +
                'is not a container or iterable'
            )
        }
        for (let elt of it) {
            if ($B.is_or_equals(item, elt)) {
                return true
            }
        }
        return false
    }
    return $B.$call(contains, _set, item)
}

$B.nb_call_attr = 0

$B.call_attr = function(obj, attr, inum, ...args) {
    // shortcut for obj.attr(...args)
    // avoids having to explicitely get obj.attr in usual cases when it is a
    // descriptor
    var is_class = obj?.tp_name !== undefined
    var klass = is_class ? undefined : $B.get_class(obj)
    if (! is_class && ! klass.$own_getattribute) {
        if(klass.tp_funcs &&
                Object.hasOwn(klass.tp_funcs, attr)){
            var func = klass.tp_funcs[attr]
            if ($B.get_class(func) === $B.builtin_method) {
                try {
                    return func(obj, ...args)
                } catch(err) {
                    $B.set_inum(inum)
                    throw err
                }
            }
        }
        var own_dict = $B.get_dict(obj)
        if ($B.get_class(klass) === _b_.type) {
            var in_klass_dict = $B.get_dict(klass)[attr]
            if (in_klass_dict?.[$B.OB_TYPE] === $B.function) {
                $B.nb_call_attr++
                if (own_dict && Object.hasOwn(own_dict, attr)) {
                    return $B.CALL(own_dict[attr], inum, ...args)
                } else {
                    try {
                        return in_klass_dict.bind(null, obj)(...args)
                    } catch(err) {
                        $B.set_inum(inum)
                        throw err
                    }
                }
            }
        }
    }
    return $B.CALL($B.GETATTR(obj, attr, inum), inum, ...args)
}

var counter = 0

$B.nb_call_factory = 0

$B.CALL = function(callable, inum, ...args) {
    var test = false
    if (test) {
        console.log('call', callable, inum)
    }
    try {
        return $B.$call(callable, ...args)
    } catch (err) {
        $B.set_inum(inum)
        throw err
    }
}

$B.$call = function(callable, ...args) {
    var test = false // callable.tp_name === 'Name' // && callable.$function_infos[1] == 'test_gen1'
    if (test) {
        console.log('call', callable, 'args', args)
    }
    if (typeof callable == 'function') {
        var res = callable(...args)
        if (callable.$in_js_module && res === undefined) {
            return _b_.None
        }
        return res
    }
    if (callable.$factory) {
        return callable.$factory(...args)
    }
    var klass = $B.get_class(callable)
    if (test) {
        console.log('call', callable, 'klass', klass, 'args', args)
    }
    var call_method = klass.tp_call
    if (test) {
        console.log('call_method', call_method)
    }
    if (call_method === $B.NULL) {
        $B.RAISE(_b_.TypeError, "'" + $B.class_name(callable) +
            "' object is not callable")
    }
    if (typeof call_method !== 'function') {
        // a descriptor, such as a classmethod, is bound before it is called
        var call_getter = $B.search_slot($B.get_class(call_method),
            'tp_descr_get', $B.NULL)
        if (call_getter !== $B.NULL) {
            return $B.$call(call_getter(call_method, callable, klass), ...args)
        }
        if ($B.get_class(call_method).tp_call !== $B.NULL) {
            // for instance __call__ might be set to dict
            return $B.$call(call_method, ...args)
        } else {
            $B.RAISE(_b_.TypeError, "'" + $B.class_name(callable) +
                "' object is not callable")
        }
    }
    if ($B.search_slot($B.get_class(call_method), 'tp_descr_get',
            $B.NULL) === $B.NULL) {
        // a builtin, such as len or a bound list.clear, has no __get__: it
        // is called as it is, without the instance
        return call_method(...args)
    }
    var res = call_method(callable, ...args)
    if (test) {
        console.log('result of call1', res)
    }
    if (callable.$in_js_module && res === undefined) {
        return _b_.None
    }
    return res
}

$B.open_context_manager = function(manager, klass, frame, inum) {
    let enter, exit
    try {
        exit = $B.$getattr(manager, '__exit__')
        enter = $B.$getattr(klass, '__enter__')
    } catch (err) {
        let msg = `object does not support the context manager protocol` +
              ' (missed __exit__ method)'
        let klass_name = $B.class_name(manager)
        frame.inum = inum
        $B.RAISE(_b_.TypeError, `'${klass_name}' ${msg}`)
    }
    let value = $B.$call(enter, manager)
    return [exit, value]
}

$B.handle_cm_error = function(err, frame, lineno, exit) {
    err = $B.exception(err, frame)
    let save_lineno = frame.$lineno
    frame.$lineno = lineno
    let $b = $B.$call(exit, $B.get_class(err), err,
        $B.$getattr(err, '__traceback__'))
    if (! $B.$bool($b)) {
        frame.$lineno = save_lineno
        throw err
    }
}

$B.handle_cm_finally = function(exc, frame, lineno, exit, satck_length) {
    if (exc) {
        frame.$lineno = lineno
        try {
            $B.$call(exit, _b_.None, _b_.None, _b_.None)
        } catch (err) {
             // If an error occurs in __exit__, make sure the stack frame is
             // preserved (it may have been modified by a "return" in the
             // "with" block)
            if ($B.count_frames() < stack_length) {
                 $B.frame_obj = $B.push_frame(frame)
            }
            throw err
        }
    }
}

// UUID is a function to produce a unique id.
// the variable $B.py_UUID is defined in brython_builtins.js
// It is a random number, reset at each Brython run
$B.UUID = function() {
    return $B.$py_UUID++
}

$B.to_num = function(obj, methods) {
    // If object's class defines one of the methods, return the result
    // of method(obj), else return null
    var expected_class = {
        "__complex__": _b_.complex,
        "__float__": _b_.float,
        "__index__": _b_.int,
        "__int__": _b_.int
    }
    var klass = $B.get_class(obj)
    for (var i = 0; i < methods.length; i++) {
        var missing = {},
            method = $B.$getattr(klass, methods[i], missing)
        if (method !== missing) {
            var res = $B.$call(method, obj)
            if (!$B.$isinstance(res, expected_class[methods[i]])) {
                $B.RAISE(_b_.TypeError, methods[i] + "returned non-" +
                    expected_class[methods[i]].__name__ +
                    "(type " + $B.get_class(res) +")")
            }
            return {result: res, method: methods[i]}
        }
    }
    return null
}


$B.PyNumber_Index = function(item) {
    switch (typeof item) {
        case "boolean":
            return item ? 1 : 0
        case "number":
        case "bigint":
            return item
        case "object":
            if ($B.is_int(item)) {
                // int subclass
                return item.value
            }
            var method = $B.$getattr(item, "__index__", _b_.None)
            if (method !== _b_.None) {
                method = typeof method == "function" ?
                            method : $B.$getattr(method, "__call__")
                return $B.int_or_bool($B.$call(method))
            } else {
                $B.RAISE(_b_.TypeError, "'" + $B.class_name(item) +
                    "' object cannot be interpreted as an integer")
            }
        default:
            $B.RAISE(_b_.TypeError, "'" + $B.class_name(item) +
                "' object cannot be interpreted as an integer")
    }
}

$B.int_or_bool = function(v) {
    switch (typeof v) {
        case "boolean":
            return v ? 1 : 0
        case "number":
        case "bigint":
            return v
        default:
            $B.RAISE(_b_.TypeError, "'" + $B.class_name(v) +
                "' object cannot be interpreted as an integer")
    }
}


var reversed_op = {"__lt__": "__gt__", "__le__":"__ge__",
    "__gt__": "__lt__", "__ge__": "__le__"}
var method2comp = {"__lt__": "<", "__le__": "<=", "__gt__": ">",
    "__ge__": ">="}


$B.rich_comp = function(op, x, y) {
    // short cut for ints and floats
    var x1 = x?.valueOf ? x.valueOf() : x,
        y1 = y?.valueOf ? y.valueOf() : y
    if((typeof x1 == "number" || typeof x1 == "bigint") &&
            (typeof y1 == "number" || typeof y1 == "bigint")){
        switch (op) {
            case "__eq__":
                return x1 == y1
            case "__ne__":
                return x1 != y1
            case "__le__":
                return x1 <= y1
            case "__lt__":
                return x1 < y1
            case "__ge__":
                return x1 >= y1
            case "__gt__":
                return x1 > y1
        }
    }
    var res

    // classes compare by identity ONLY under plain `type`; a custom
    // metaclass may define __eq__/__ne__
    if (x !== null && $B.is_type(x) && $B.get_class(x) === _b_.type) {
        if (op == "__eq__") {
            return (x === y)
        } else if (op == "__ne__") {
            return !(x === y)
        } else {
            $B.RAISE(_b_.TypeError, "'" + method2comp[op] +
                "' not supported between instances of '" + $B.class_name(x) +
                "' and '" + $B.class_name(y) + "'")
        }
    }
    // two objects of one builtin type: the type's slot, which no class
    // can override
    let x_class = $B.get_class(x)
    let y_class = $B.get_class(y)
    if (x_class === y_class && $B.is_builtin_type(x_class) &&
            typeof x_class.tp_richcompare == 'function') {
        res = x_class.tp_richcompare(x, y, op)
        if (res !== _b_.NotImplemented) {
            return res
        }
    }
    var rev_op = reversed_op[op] || op,
        y_rev_func

    // cf issue #600 and
    // https://docs.python.org/3/reference/datamodel.html :
    // "If the operands are of different types, and right operand's type
    // is a direct or indirect subclass of the left operand's type, the
    // reflected method of the right operand has priority, otherwise the
    // left operand's method has priority."
    if ($B.get_mro(y_class).indexOf(x_class) > -1) {
        y_rev_func = $B.$getattr(y_class, rev_op)
        res = $B.$call(y_rev_func, y, x)
        if (res !== _b_.NotImplemented) {
            return res
        }
    }

    var in_mro = $B.search_in_mro(x_class, op)
    if (in_mro === undefined) {
        $B.RAISE(_b_.TypeError, `no attribute ${op}`)
    }
    var getter = $B.get_class(in_mro).tp_descr_get
    if (getter) {
        var comp_func = getter(in_mro, x)
        res = $B.$call(comp_func, y)
    } else {
        if (typeof in_mro !== 'function') {
            var call_in_mro = $B.search_slot($B.get_class(in_mro), 'tp_call')
            if (call_in_mro) {
                res = call_in_mro(in_mro, x, y)
            } else {
                $B.RAISE(_b_.TypeError, `not callable {op}`)
            }
        } else {
            try {
                res = in_mro(x, y)
            } catch (err) {
                console.log('error, in_mro', in_mro, 'x', x, 'y', y)
                throw err
            }
        }
    }
    var test = false // x === true && y === true // y === _b_.None && op == '__gt__'
    if (test) {
        console.log('rich comp', x, y, op, 'res', res)
        console.log('in mro', in_mro)
    }
    if (res !== _b_.NotImplemented) {
        return res
    }
    if (y_rev_func === undefined) {
        // If y_rev_func is defined, it was called above, so don't try
        // a second time
        y_rev_func = $B.$getattr(y_class, rev_op)
        res = $B.$call(y_rev_func, y, x)
        if (res !== _b_.NotImplemented ) {
            return res
        }
    }

    // If both operands return NotImplemented, compare by identity if the
    // operand is __eq__ or __ne__, raise TypeError otherwise
    if (op == "__eq__") {
        return x === y
    } else if (op == "__ne__") {
        return x !== y
    }

    $B.RAISE(_b_.TypeError, "'" + method2comp[op] +
        "' not supported between instances of '" + $B.class_name(x) +
        "' and '" + $B.class_name(y) + "'")
}

$B.get_position_from_inum = function(inum) {
    // Get position from pseudo instruction number
    if ($B.frame_obj !== null) {
        var frame = $B.frame_obj.frame
        if (frame.positions) {
            return frame.positions[Math.floor(inum / 2)]
        }
    }
}

$B.rich_op = function(op, x, y, inum) {
    try {
        return $B.rich_op1(op, x, y)
    } catch (exc) {
        $B.set_inum(inum)
        throw exc
    }
}

$B.rich_op1 = function(op, x, y) {
    // shortcuts
    var res_is_int,
        res_is_float,
        x_num,
        y_num
    if (typeof x == "number") {
        x_num = x
        if (typeof y == "number") {
            res_is_int = true
            y_num = y
        } else if (y[$B.OB_TYPE] === _b_.float) {
            res_is_float = true
            y_num = y.value
        }
    } else if (x[$B.OB_TYPE] === _b_.float) {
        x_num = x.value
        if (typeof y == "number") {
            y_num = y
            res_is_float = true
        } else if (y[$B.OB_TYPE] === _b_.float) {
            res_is_float = true
            y_num = y.value
        }
    }
    if (res_is_int || res_is_float) {
        var z
        switch (op) {
            case "__add__":
                z = x_num + y_num
                break
            case "__sub__":
                z = x_num - y_num
                break
            case "__mul__":
                z = x_num * y_num
                break
            case '__pow__':
                if (res_is_int && y_num >= 0) {
                    return _b_.int.$int_or_long(BigInt(x_num) ** BigInt(y_num))
                }
                break
            case "__truediv__":
                if (y_num == 0) {
                    $B.RAISE(_b_.ZeroDivisionError, "division by zero")
                }
                // always returns a float
                z = x_num / y_num
                return {[$B.OB_TYPE]: _b_.float, value: z}
        }
        if (z) {
            if (res_is_int && Number.isSafeInteger(z)) {
                return z
            } else if (res_is_float) {
                return {[$B.OB_TYPE]: _b_.float, value: z}
            }
        }
    } else if (typeof x == "string" && typeof y == "string" && op == "__add__") {
        return x + y
    }

    var test = false // op == '__floordiv__'

    if (test) {
        console.log(op, x, y)
    }

    var x_type = $B.get_class(x),
        y_type = $B.get_class(y)

    var rop = '__r' + op.substr(2),
        method
    if (x_type === y_type) {
        // For objects of the same type, don't try the reversed operator
        if (test) {
            console.log(op, 'same type', x_type.tp_name)
        }
        method = $B.$getattr(x_type, op, $B.NULL)
        if (method === $B.NULL) {
            var kl_name = $B.class_name(x)
            $B.RAISE(_b_.TypeError, "unsupported operand type(s) " +
                "for " + $B.method_to_op[op] + ": '" + kl_name + "' and '" +
                kl_name + "'")
        }
        var same_res = $B.$call(method, x, y)
        if (same_res === _b_.NotImplemented) {
            if (op == '__mul__' && x_type.$is_sequence) {
                $B.RAISE(_b_.TypeError, "can't multiply sequence by " +
                    `non-int of type '${$B.class_name(y)}'`)
            }
            $B.RAISE(_b_.TypeError, "unsupported operand type(s) " +
                "for " + $B.method_to_op[op] + ": '" + $B.class_name(x) +
                "' and '" + $B.class_name(y) + "'")
        }
        return same_res
    }

    if (_b_.issubclass(y_type, x_type)) {
        // issue #1686
        var reflected_left = $B.$getattr(x_type, rop, false),
            reflected_right = $B.$getattr(y_type, rop, false)
        if(reflected_right && reflected_left &&
                reflected_right !== reflected_left){
            return $B.$call(reflected_right, y, x)
        }
    }
    if (op == '__mul__') {
        if (x_type.$is_sequence && $B.$isinstance(y, [_b_.float, _b_.complex])) {
            $B.RAISE(_b_.TypeError, "can't multiply sequence by " +
                `non-int of type '${$B.class_name(y)}'`)
        }
        if (y_type.$is_sequence && $B.$isinstance(x, [_b_.float, _b_.complex])) {
            $B.RAISE(_b_.TypeError, "can't multiply sequence by " +
                `non-int of type '${$B.class_name(x)}'`)
        }
    }
    var res
    var fail
    var op_method = $B.search_in_mro(x_type, op, $B.NULL)

    if (test) {
        console.log('x', x, 'op', op, 'op_method', op_method)
    }
    if (op_method !== $B.NULL) {
        if (test) {
            console.log('type(op_method) has __get__ ?', _b_.hasattr(op_method, '__get__'))
        }
        var getter = $B.$getattr($B.get_class(op_method), '__get__', $B.NULL)
        if (test) {
            console.log(x, 'getter', getter)
        }
        if (getter !== $B.NULL) {
            op_method = $B.$call(getter, op_method, $B.NULL)
        }
        res = $B.$call(op_method, x, y)
        if (res !== _b_.NotImplemented) {
            return res
        }
    }
    var rop_method = $B.search_in_mro(y_type, rop, $B.NULL)
    if (rop_method !== $B.NULL) {
        res = $B.$call(rop_method, y, x)
        if (res !== _b_.NotImplemented) {
            return res
        }
    }

    $B.RAISE(_b_.TypeError,
        `unsupported operand type(s) for ${$B.method_to_op[op]}:` +
        ` '${$B.class_name(x)}' and '${$B.class_name(y)}'`)
}

$B.is_none = function(o) {
    return o === undefined || o === null || o == _b_.None
}

// used to detect recursion in repr() / str() of lists and dicts
var repr_stack = new Set()

$B.repr = {
    depth: 0, // nested calls of repr()
    enter: function(obj) {
        var obj_id = _b_.id(obj)
        if (repr_stack.has(obj_id)) {
            return true
        } else {
            repr_stack.add(obj_id)
        }
    },
    leave: function(obj) {
        repr_stack.delete(_b_.id(obj))
    },
    clear: function() {
        repr_stack.clear()
    }
}

})(__BRYTHON__);

