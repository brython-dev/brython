"use strict";
;(function($B) {

var _b_ = $B.builtins,
    _window = globalThis,
    isWebWorker = ('undefined' !== typeof WorkerGlobalScope) &&
            ("function" === typeof importScripts) &&
            (navigator instanceof WorkerNavigator)

function missing_required_kwonly(fname, args) {
    var plural = args.length == 1 ? '' : 's',
        arg_list
    args = args.map(x => `'${x}'`)
    if (args.length == 1) {
        arg_list = args[0]
    } else if (args.length == 2) {
        arg_list = args[0] + ' and ' + args[1]
    } else {
        arg_list = args.slice(0, args.length - 1).join(', ') + ', and ' +
            args[args.length - 1]
    }
    $B.RAISE(_b_.TypeError, fname + '() ' +
        `missing ${args.length} required keyword-only argument${plural}: ` +
        arg_list)
}

function missing_required_pos(fname, args) {
    var plural = args.length == 1 ? '' : 's',
        arg_list
    args = args.map(x => `'${x}'`)
    if (args.length == 1) {
        arg_list = args[0]
    } else if (args.length == 2) {
        arg_list = args[0] + ' and ' + args[1]
    } else {
        arg_list = args.slice(0, args.length - 1).join(', ') + ', and ' +
            args[args.length - 1]
    }
    $B.RAISE(_b_.TypeError, fname + '() ' +
        `missing ${args.length} required positional argument${plural}: ` +
        arg_list)
}

function multiple_values(fname, arg) {
    $B.RAISE(_b_.TypeError, fname + '() ' +
        `got multiple values for argument '${arg}'`)
}

function pos_only_passed_as_keyword(fname, arg) {
    return $B.EXC(_b_.TypeError, fname +
        `() got some positional-only arguments passed as keyword arguments:` +
        ` '${arg}'`)
}

function too_many_pos_args(fname, kwarg, arg_names, nb_kwonly, defaults, args, slots) {
    var nb_pos = args.length,
        last = $B.last(args)
    if (last !== null && last !== undefined && last[$B.KW]) {
        // Unexpected keyword args take precedence
        if (! kwarg) {
            var kw = $B.parse_kwargs(last[$B.KW], fname)
            for (var k in kw) {
                if (! slots.hasOwnProperty(k)) {
                    var suggestion = $B.offer_suggestions_for_unexpected_keyword_error(arg_names, k)
                    throw unexpected_keyword(fname, k, suggestion)
                }
            }
        }
        nb_pos--
    }
    var nb_def = defaults.length
    var expected = arg_names.length - nb_kwonly,
        plural = expected == 1 ? '' : 's'
    if (nb_def) {
        expected = `from ${expected - nb_def} to ${expected}`
        plural = 's'
    }
    var verb = nb_pos == 1 ? 'was' : 'were'
    return $B.EXC(_b_.TypeError, fname + '() takes ' +
        `${expected} positional argument${plural} but ${nb_pos} ${verb} given`)
}

$B.check_expected_keywords = function(name, kw, expected) {
    for (let [k, v] of $B.dict_key_values(kw)) {
        if (! expected.includes(k)) {
            var suggestion =
                $B.offer_suggestions_for_unexpected_keyword_error(expected, k)
            throw unexpected_keyword(name, k, suggestion)
        }
    }
}

function unexpected_keyword(fname, k, suggestion) {
    var msg = `${fname}() got an unexpected keyword argument '${k}'`
    if (suggestion !== _b_.None) {
        msg += `. Did you mean: '${suggestion}'?`
    }
    return $B.EXC(_b_.TypeError, msg)
}

$B.unexpected_keyword = unexpected_keyword

var empty = {empty: true}

$B.args = function(fname, argcount, slots, args, $dobj, vararg, kwarg,
        nb_posonly){
    // Called by built-in functions / methods
    var var_names = Object.keys(slots)
    // every argument given by position and none in excess, no keyword-only
    // parameter: each in its slot, its default for a missing one
    if (! vararg && ! kwarg && var_names.length == argcount &&
            args.length <= argcount) {
        for (var i = 0; i < argcount; i++) {
            if (i < args.length) {
                var arg = args[i]
                if (arg && arg[$B.KW]) {
                    break
                }
                if (arg && $B.get_class(arg) === $B.generator) {
                    slots.$has_generators = true
                }
                slots[var_names[i]] = arg
            } else if ($dobj && Object.hasOwn($dobj, var_names[i])) {
                slots[var_names[i]] = $dobj[var_names[i]]
            } else {
                break
            }
        }
        if (i == argcount) {
            return slots
        }
    }
    var nb_posonly = nb_posonly || 0,
        nb_kwonly = var_names.length - argcount,
        defaults  = [],
        kwdefaults = $B.empty_dict()

    if ($dobj) {
        for (var i = 0, len = var_names.length; i < len; i++) {
            var var_name = var_names[i]
            if (Object.hasOwn($dobj, var_name)) {
                if (i < argcount) {
                    defaults.push($dobj[var_name])
                } else {
                    $B.str_dict_set(kwdefaults, var_name, $dobj[var_name])
                }
            }
        }
    }
    for (var k in slots) {
        slots[k] = empty
    }
    return $B.parse_args(args, fname, argcount, slots, var_names, defaults,
                    kwdefaults, vararg, kwarg, nb_posonly, nb_kwonly)
}

$B.single_arg = function(fname, arg, args) {
    var slots = {}
    slots[arg] = null
    var $ = $B.args(fname, 1, slots, args)
    return $[arg]
}

$B.parse_args = function(args, fname, argcount, slots, arg_names, defaults,
                    kwdefaults, vararg, kwarg, nb_posonly, nb_kwonly){
    // Algorithm to parse the arguments ("args") for the function with the
    // specified name, argcount etc.
    // "slots" is a JS object initialized with keys = function named
    // parameters, values set to the object `empty` (argument values could be
    // Javascript `undefined` or `null`)
    // Returns "slots" filled with the arguments passed to the function +
    // tuple if vararg is set + dict if kwarg is set
    var nb_passed = args.length,
        nb_passed_pos = nb_passed, // nb_passed - 1 if there are keyword args
        nb_expected = arg_names.length,
        nb_pos_or_kw = nb_expected - nb_kwonly,
        posonly_set,
        nb_def = defaults.length,
        varargs = vararg ? [] : undefined,
        extra_kw = kwarg ? {} : undefined,
        kw

    // Handle arguments passed to the function
    for (var i = 0; i < nb_passed; i++) {
        var arg = args[i]
        if (arg && $B.get_class(arg) === $B.generator) {
            slots.$has_generators = true
        }
        if (arg && arg[$B.KW]) {
            // function was called with keyword arguments
            nb_passed_pos--
            kw = $B.parse_kwargs(arg[$B.KW], fname)
        } else {
            var arg_name = arg_names[i]
            if (arg_name !== undefined) {
                if (i >= nb_pos_or_kw) {
                    if (vararg) {
                        varargs.push(arg)
                    } else {
                        throw too_many_pos_args(
                            fname, kwarg, arg_names, nb_kwonly, defaults,
                            args, slots)
                    }
                } else {
                    if (i < nb_posonly) {
                        posonly_set = posonly_set ?? {}
                        posonly_set[arg_name] = true
                    }
                    slots[arg_name] = arg
                }
            } else if (vararg) {
                varargs.push(arg)
            } else {
                throw too_many_pos_args(
                    fname, kwarg, arg_names, nb_kwonly, defaults, args, slots)
            }
        }
    }

    // Remaining expected positional or keyword parameters: are they passed in
    // keywords, or do they have a default value ?
    for (var j = nb_passed_pos; j < nb_pos_or_kw; j++) {
        var arg_name = arg_names[j]
        if (kw && kw.hasOwnProperty(arg_name)) {
            // value passed in keywords
            if (j < nb_posonly) {
                // positional-only argument name is found in keyword args; it
                // might have a default value; in this case, (A) if there is a
                // **kwargs, the keyword arg is put in kwargs (B) otherwise an
                // exception is raised.
                //
                // Example :
                //     def f(x='a', /, **kwargs):
                //         assert x == 'a'
                //         assert kwargs['x'] == 'b'
                //
                //     f(x='b')
                //
                // Case (B) is handled here, case (A) later in the code, after
                // looking for a default value
                if (! kwarg) {
                    throw pos_only_passed_as_keyword(fname, arg_name)
                }
            } else {
                slots[arg_name] = kw[arg_name]
                kw[arg_name] = empty
            }
        }
        if (slots[arg_name] === empty) {
            // search in defaults
            var def_value = defaults[j - (nb_pos_or_kw - nb_def)]
            if (def_value !== undefined) {
                slots[arg_name] = def_value
                if (j < nb_posonly) {
                    // Cf. comment above, case (A)
                    if (kw && kw.hasOwnProperty(arg_name) && kwarg) {
                        extra_kw[arg_name] = kw[arg_name]
                        kw[arg_name] = empty
                    }
                }
            } else {
                var missing_pos = arg_names.slice(j, nb_pos_or_kw - nb_def)
                throw missing_required_pos(fname, missing_pos)
            }
        }
    }

    // expected kw-only parameters
    var missing_kwonly
    for (var i = nb_pos_or_kw; i < nb_expected; i++) {
        var arg_name = arg_names[i]
        if (kw && kw.hasOwnProperty(arg_name)) {
            slots[arg_name] = kw[arg_name]
            kw[arg_name] = empty
        } else {
            var kw_def = $B.str_dict_get(kwdefaults, arg_name)
            if (kw_def !== $B.NULL) {
                slots[arg_name] = kw_def
            } else {
                missing_kwonly = missing_kwonly ?? []
                missing_kwonly.push(arg_name)
            }
        }
    }

    if (missing_kwonly) {
        throw missing_required_kwonly(fname, missing_kwonly)
    }

    if (! kwarg) {
        for (var k in kw) {
            if (! slots.hasOwnProperty(k)) {
                var suggestion = $B.offer_suggestions_for_unexpected_keyword_error(
                    arg_names, k)
                throw unexpected_keyword(fname, k, suggestion)
            }
        }
    }

    // keyword arguments not handled in previous steps
    for (var k in kw) {
        if (kw[k] === empty) {
            continue
        }
        if (! slots.hasOwnProperty(k)) {
            if (kwarg) {
                extra_kw[k] = kw[k]
            }
        } else if (slots[k] !== empty) {
            if (posonly_set && posonly_set[k] && kwarg) {
                // a keyword arg has the same name as a posonly arg and
                // function has **kwarg: put key/value in kwarg
                // Cf. issue 2167
                extra_kw[k] = kw[k]
            } else {
                throw multiple_values(fname, k)
            }
        } else {
            slots[k] = kw[k]
        }
    }

    if (kwarg) {
        slots[kwarg] = _b_.dict.$from_js(extra_kw)
    }
    if (vararg) {
        slots[vararg] = $B.fast_tuple(varargs)
    }

    return slots
}

$B.parse_kwargs = function(kw_args, fname) {
    var kwa = kw_args[0]
    for (var i = 1, len = kw_args.length; i < len; i++) {
        var kw_arg = kw_args[i],
            key,
            value
        if ($B.get_class(kw_arg) === _b_.dict) {
            for (let [k, v] of $B.dict_key_values(kw_arg)) {
                if ($B.is_str(k)) {
                    k = _b_.str.$to_string(k)
                } else {
                    $B.RAISE(_b_.TypeError,
                        `${fname}() keywords must be strings`
                    )
                }
                if (kwa[k] !== undefined) {
                    $B.RAISE(_b_.TypeError,
                        `${fname}() got multiple values for keyword argument '${k}'`
                    )
                } else {
                    kwa[k] = v
                }
            }
        } else {
            // For arguments passed as **kw, kw is just expected to have keys()
            // and __getitem__()
            var cls = $B.get_class(kw_arg)
            try {
                var keys_method = $B.$getattr(cls, 'keys')
            } catch (err) {
                $B.RAISE(_b_.TypeError, `${fname}() argument ` +
                    `after ** must be a mapping, not ${$B.class_name(kw_arg)}`)
            }
            var keys_iter = $B.make_js_iterator($B.$call(keys_method, kw_arg)),
                getitem
            for (var k of keys_iter) {
                if (typeof k !== "string") {
                    $B.RAISE(_b_.TypeError, fname +
                        "() keywords must be strings")
                }
                if (kwa[k] !== undefined) {
                    $B.RAISE(_b_.TypeError, fname +
                        "() got multiple values for argument '" +
                        k + "'")
                }
                if (! getitem) {
                    try {
                        getitem = $B.$getattr(cls, '__getitem__')
                    } catch (err) {
                        $B.RAISE(_b_.TypeError,
                            `'${$B.class_name(kw_arg)}' object is not subscriptable`)
                    }
                }
                kwa[k] = $B.$getitem1(kw_arg, k)
            }
        }
    }
    return kwa
}

$B.parse_tuple = function(args, start, types) {
    // check the part of the array 'args' starting at position 'start'
    // check that this part has the same length as 'types', then that
    // each item has the expected type
    if (args.length - start !== types.length) {
        $B.RAISE(_b_.TypeError,
            `function takes exactly ${types.length} arguments ` +
            `(${args.length - start} given)`
        )
    }
    for (let i = 0, len = types.length; i < len; i++) {
        let type = types[i]
        let arg = args[start + i]
        switch(type) {
            case 'O': // any type
                break
            case 'U': // str-like
                if (! $B.is_str(arg)) {
                    $B.RAISE(_b_.TypeError,
                        `argument ${i + 1} must be str, ` +
                        `not ${$B.class_name(arg)}`
                    )
                }
                break
            case 'n': // int-like
                $B.PyNumber_Index(arg) // raise exception if not ok
                break
        }
    }
}

$B.check_nb_args = function(name, expected, args) {
    // Check the number of arguments
    var len = args.length,
        last = args[len - 1]
    if (last && last[$B.KW]) {
        var kw = last[$B.KW]
        if (kw[1]) {
            if (_b_.len(kw[1]) == 0) {
                len--
            }
        }
    }
    if (len != expected) {
        nb_args_error(name, expected, len)
    }
}

function nb_args_error(name, expected, given) {
    // A builtin that takes no argument or exactly one is named with its
    // parentheses, one that takes several by its bare name
    if (expected == 0) {
        $B.RAISE(_b_.TypeError, name + "() takes no arguments" +
            " (" + given + " given)")
    } else if (expected == 1) {
        $B.RAISE(_b_.TypeError, name + "() takes exactly one argument" +
            " (" + given + " given)")
    }
    $B.RAISE(_b_.TypeError, name.split('.').pop() + " expected " +
        expected + " arguments, got " + given)
}

$B.check_no_kw = function(name, x, y) {
    // Throw error if one of x, y is a keyword argument
    if((x[$B.KW] && x[$B.KW][0] && Object.keys(x[$B.KW][0]).length > 0) ||
            (y !== undefined && y[$B.KW])){
        $B.RAISE(_b_.TypeError, name + "() takes no keyword arguments")
    }
}

$B.keyword_is_empty = function(kw) {
    var first = kw[0]
    for (var key in first) {
        return false
    }
    for (var i = 1; i < kw.length; i++) {
        if (_b_.dict.mp_length(kw[i]) > 0) {
            return false
        }
    }
    return true
}

$B.check_nb_args_no_kw = function(name, expected, args, method) {
    // Check the number of arguments and absence of keyword args. The
    // arguments of a method start with the instance, which is not counted
    var len = args.length,
        last = args[len - 1]
    if (last && last[$B.KW]) {
        len--
        if (! $B.keyword_is_empty(last[$B.KW])) {
            $B.RAISE(_b_.TypeError, name + "() takes no keyword arguments")
        }
    }
    if (method) {
        len--
    }
    if (len != expected) {
        nb_args_error(name, expected, len)
    }
}

$B.meth_noargs = function(qualname, args) {
    // Check the absence of keyword args and that there is only one
    // positional argument (self)
    var len = args.length,
        last = args[len - 1]
    if (last && last[$B.KW]) {
        len--
        if (! $B.keyword_is_empty(last[$B.KW])) {
            $B.RAISE(_b_.TypeError, qualname + "() takes no keyword arguments")
        }
    }
    if (len != 1) {
        $B.RAISE(_b_.TypeError, `${qualname}() takes no arguments` +
            ` (${len - 1} given)`)
    }
}

$B.unpack_args = function(name, args, vars, defaults) {
    var args_length = args.length
    for (var i = 0, len = vars.length; i < len; i++) {
        if (i >= args.length) {
            if (! defaults || ! defaults.hasOwnProperty(vars[i])) {
                $B.RAISE(_b_.TypeError, `${name}() missing argument '${vars[i]}'`)
            }
            args[i] = defaults[vars[i]]
        }
    }
    return args
}

$B.check_kw_empty = function(name, kw) {
    if (kw && _b_.dict.mp_length(kw) > 0) {
        $B.RAISE(_b_.TypeError, `${name}() takes no keyword arguments`)
    }
}

$B.parse_args_kw = function(fname, args) {
    var last = args[args.length - 1]
    if (last?.[$B.KW]) {
        var kw = $B.parse_kwargs(last[$B.KW], fname)
        kw[$B.OB_TYPE] = _b_.dict
        args = Array.from(args)
        args.pop()
        return [args, kw]
    }
    return [args, $B.empty_dict()]
}

$B.get_class = function(obj) {
    // generally we get the attribute __class__ of an object by obj.__class__
    // but Javascript builtins used by Brython (functions, numbers, strings...)
    // don't have this attribute so we must return it
    if (obj === null) {
        return $B.NullType // in builtin_modules.js
    }
    if (obj === undefined) {
        return $B.UndefinedType // idem
    }
    let klass = obj.ob_type
    if (klass?.tp_name !== undefined) {
        return obj.ob_type
    }
    if (obj[$B.OB_TYPE]) {
        return obj[$B.OB_TYPE]
    }

    switch (typeof obj) {
        case "number":
            if (Number.isInteger(obj)) {
                return _b_.int
            }
            break
        case "bigint":
            return _b_.int
        case "string":
            return _b_.str
        case "boolean":
            return _b_.bool
        case "function":
            // Python functions have ob_type set
            return $B.JSFunction
        case "object":
            if (Array.isArray(obj)) {
                return $B.js_array
            } else if (typeof Node !== "undefined") { // undefined in Web Workers
                if (obj instanceof Node) {
                    if (obj.tagName) {
                        var res = $B.module_getattr($B.imported['browser.html'], obj.tagName)
                        return res === $B.NULL ? $B.DOMNode : res
                    }
                    return $B.DOMNode
                } else if (obj instanceof Event) {
                    return $B.DOMEvent
                } else if (obj.ownerDocument) {
                    var view = obj.ownerDocument.defaultView
                    if (obj instanceof view.Node) {
                        if (obj.tagName) {
                            var res = $B.module_getattr($B.imported['browser.html'], obj.tagName)
                            return res === $B.NULL ? $B.DOMNode : res
                        }
                        return $B.DOMNode
                    } else if (obj instanceof view.event) {
                        return $B.DOMEvent
                    }
                } else if (obj.defaultView) {
                    // document in an iframe
                    return $B.DOMNode
                }
            } else if (obj instanceof Event) {
                return $B.DOMEvent
            }
            break
    }
    return $B.get_jsobj_class(obj)
}

$B.set_type = function(obj, type) {
    obj.ob_type = type
}

$B.exact_type = function(obj, cls) {
    var klass = $B.get_class(obj)
    if (Array.isArray(cls)) {
        for (var item of cls) {
            if (klass === item) {
                return true
            }
        }
        return false
    } else {
        return klass === cls
    }
}

$B.class_name = function(obj) {
    var klass = $B.get_class(obj)
    if (klass === $B.JSObj) {
        return 'Javascript ' + obj.constructor.name
    } else {
        return klass.tp_name ?? klass.__name__
    }
}

$B.get_mro = function(klass) {
    return klass.tp_mro ?? klass.__mro__
}
$B.get_name = function(klass) {
    return klass.tp_name ?? klass.__name__
}

$B.make_js_iterator_no_trace = function(iterator) {
    if (Array.isArray(iterator)) {
        if (iterator.ob_type === _b_.list || iterator.ob_type === _b_.tuple) {
            return iterator[Symbol.iterator]()
        } else if (! iterator.ob_type) {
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

$B.make_js_iterator = function(iterator, frame, lineno, inum) {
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

    var cls = $B.get_class(iterator)
    if (Object.hasOwn(cls, $B.FAST_ITER)) {
        return cls[$B.FAST_ITER](iterator, set_lineno, frame, lineno, inum)
    }

    var it = $B.$iter(iterator)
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
            if (in_klass_dict?.ob_type === $B.function) {
                $B.nb_call_attr++
                if (own_dict && Object.hasOwn(own_dict, attr)) {
                    return $B.$call_with_position(own_dict[attr], inum, ...args)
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
    return $B.$call_with_position($B.$getattr_pep657(obj, attr, inum), inum, ...args)
}

var counter = 0

$B.nb_call_factory = 0

$B.$call_with_position = function(callable, inum, ...args) {
    var test = false // callable.ob_type === $B.coroutine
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

// Code to add support of "reflected" methods to built-in types
// If a type doesn't support __add__, try method __radd__ of operand

var r_opnames = ["add", "sub", "mul", "truediv", "floordiv", "mod", "pow",
    "lshift", "rshift", "and", "xor", "or"]
var ropsigns = ["+", "-", "*", "/", "//", "%", "**", "<<", ">>", "&", "^",
     "|"]

$B.make_rmethods = function(klass) {
    for (var r_opname of r_opnames) {
        if(klass["__r" + r_opname + "__"] === undefined &&
                klass['__' + r_opname + '__']){
            klass["__r" + r_opname + "__"] = (function(name) {
                return function(self, other) {
                    return klass["__" + name + "__"](other, self)
                }
            })(r_opname)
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

$B.enter_frame = function(frame, __file__, lineno) {
    // Enter execution frame
    var count = $B.frame_obj === null ? 0 : $B.frame_obj.count
    if (count > $B.recursion_limit) {
        var exc = $B.EXC(_b_.RecursionError, "maximum recursion depth exceeded")
        $B.set_exc(exc, frame)
        throw exc
    }
    frame.ob_type = $B.frame
    frame.__file__ = __file__
    frame.$lineno = lineno
    frame.$f_trace = _b_.None
    // frame.$has_generators = !! frame[1].$has_generators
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
    var klass = $B.get_class(x)
    if (klass === $B.get_class(y) && $B.is_builtin_type(klass) &&
            typeof klass.tp_richcompare == 'function') {
        res = klass.tp_richcompare(x, y, op)
        if (res !== _b_.NotImplemented) {
            return res
        }
    }
    var rev_op = reversed_op[op] || op,
        y_rev_func
    if (x?.ob_type && y?.ob_type) {
        // cf issue #600 and
        // https://docs.python.org/3/reference/datamodel.html :
        // "If the operands are of different types, and right operand's type
        // is a direct or indirect subclass of the left operand's type, the
        // reflected method of the right operand has priority, otherwise the
        // left operand's method has priority."
        if ($B.get_mro(y.ob_type).indexOf(x.ob_type) > -1) {
            y_rev_func = $B.$getattr($B.get_class(y), rev_op)
            res = $B.$call(y_rev_func, y, x)
            if (res !== _b_.NotImplemented) {
                return res
            }
        }
    }

    var in_mro = $B.search_in_mro($B.get_class(x), op)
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
        y_rev_func = $B.$getattr($B.get_class(y), rev_op)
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
        } else if (y.ob_type === _b_.float) {
            res_is_float = true
            y_num = y.value
        }
    } else if (x.ob_type === _b_.float) {
        x_num = x.value
        if (typeof y == "number") {
            y_num = y
            res_is_float = true
        } else if (y.ob_type === _b_.float) {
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
                return {ob_type: _b_.float, value: z}
        }
        if (z) {
            if (res_is_int && Number.isSafeInteger(z)) {
                return z
            } else if (res_is_float) {
                return {ob_type: _b_.float, value: z}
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

