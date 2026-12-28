"use strict";

(function($B) {

let _b_ = $B.builtins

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

function missing_names(missing) {
    var len = missing.length
    var plural = len == 1 ? '' : 's'
    var report
    switch (len) {
        case 1:
            report = `${missing[0]}`
            break
        case 2:
            report = `${missing[0]} and ${missing[1]}`
            break
        default:
            report = `${missing.slice(0, len - 1).join(', ')}, and ` +
                `${missing[len - 1]}`
            break
    }
    return report
}

function add_to_kwargs(kw_dict, key, value) {
    _b_.dict.$setitem(kw_dict, key, value)
}

$B.reset_args_parser = function(self) {
    self.$arguments_parser = make_arguments_parser(self)
}

$B.args_parser = function(f, args) {
    if (! f.$arguments_parser) {
        f.$arguments_parser = make_arguments_parser(f)
    }
    return f.$arguments_parser(f, args)
}

function make_arguments_parser(f) {
    /*
    var parse_debug = 0
    if (parse_debug) {
        for (var attr in $B.func_attrs) {
            console.log(attr, f.$function_infos[$B.func_attrs[attr]])
        }
    }
    */

    var infos = f.$function_infos
    var name = infos[$B.func_attrs.__name__]
    var arg_names = infos[$B.func_attrs.arg_names]
    var positional_length = infos[$B.func_attrs.positional_length]
    var kwonly_length = infos[$B.func_attrs.kwonlyargs_length]
    var vararg = infos[$B.func_attrs.args_vararg]
    var kwarg = infos[$B.func_attrs.args_kwarg]
    var defaults = infos[$B.func_attrs.__defaults__]
    var posonly_length = infos[$B.func_attrs.posonlyargs_length]
    var kwonly_defs = infos[$B.func_attrs.__kwdefaults__]
    var nb_formal = positional_length + kwonly_length

    var parser = function(f, args) {

        var def_obj
        if (defaults !== _b_.None) {
            def_obj = {}
            var start_defs = positional_length - defaults.length
            for (var i = start_defs; i < positional_length; i++) {
                def_obj[arg_names[i]] = defaults[i - start_defs]
            }
        }
        if (kwonly_defs !== _b_.None) {
            def_obj = def_obj ?? {}
            for (var key in kwonly_defs) {
                def_obj[key] = kwonly_defs[key]
            }
        }

        var too_many_pos = 0
        var posonly_as_keywords

        const locals = $B.empty_dict()
        var filled_pos = 0
        var vargs

        if (kwarg !== null) {
            locals[kwarg] = $B.empty_dict()
        }

        const args_length = args.length
        const last_arg = args[args_length - 1]
        const has_kw = last_arg?.[$B.KW]

        const nb_pos = has_kw ? args_length - 1 : args_length

        if (vararg !== null) {
            locals[vararg] = vargs = $B.fast_tuple()
        }

        if (nb_pos <= positional_length) {
            for (let iarg = 0; iarg < nb_pos; iarg++) {
                locals[arg_names[iarg]] = args[iarg]
            }
            filled_pos = nb_pos
        } else {
            for (let iarg = 0; iarg < positional_length; iarg++) {
                locals[arg_names[iarg]] = args[iarg]
            }
            filled_pos = positional_length
            if (vararg !== null) {
                for (let j = positional_length; j < nb_pos; j++) {
                    vargs.push(args[j])
                }
            } else {
                too_many_pos = nb_pos - positional_length
            }
        }

        if (has_kw) {

            function add_key(key, value) {
                let kw_key = key
                if (typeof key != 'string'){
                    if($B.is_str(key)) {
                        // a subclass of str names the argument by its value
                        key = key.$brython_value
                    } else {
                        $B.RAISE(_b_.TypeError, 'keywords must be strings')
                    }
                }
                var index = arg_names.indexOf(key)
                if (index == -1) {
                    if (kwarg) {
                        add_to_kwargs(locals[kwarg], kw_key, value)
                        return
                    } else {
                        let qualname = infos[$B.func_attrs.__qualname__]
                        $B.RAISE(_b_.TypeError, qualname +
                            `() got an unexpected keyword argument '${key}'`)
                    }
                }
                if (locals.hasOwnProperty(key)) {
                    if (kwarg && index < posonly_length) {
                        $B.str_dict_set(locals[kwarg], key, value)
                        return
                    }
                    $B.RAISE(_b_.TypeError, name +
                        `() got multiple values for argument '${key}'`)
                }
                if (index < posonly_length) {
                    if(defaults === _b_.None ||
                            index <= positional_length - defaults.length){
                        // no default value for key as positional
                        if (kwarg) {
                            $B.str_dict_set(locals[kwarg], key, value)
                        } else {
                            posonly_as_keywords = posonly_as_keywords ?? []
                            posonly_as_keywords.push(key)
                        }
                    }
                } else {
                    locals[key] = value
                    filled_pos++
                }
            }

            var elt = last_arg
            for (let key in elt[$B.KW][0]) {
                add_key(key, elt[$B.KW][0][key])
            }
            for (let i = 1; i< elt[$B.KW].length; i++) {
                let mapping = elt[$B.KW][i]
                let klass = $B.get_class(mapping)
                if (klass === _b_.dict) {
                    for (let [k, v] of $B.dict_key_values(mapping)) {
                        add_key(k, v)
                    }
                } else {
                    let keys_method = $B.$getattr(klass, 'keys', null)
                    // getitem is the instance's __getitem__, not the classe's
                    // because klass.__getitem__ might be a staticmethod
                    // Cf. PR #3210
                    let getitem = $B.$getattr(mapping, '__getitem__', null)
                    if (keys_method === null || getitem === null) {
                        $B.RAISE(_b_.TypeError,
                            `${name} argument after ** must be a mapping, ` +
                            `not ${$B.class_name(elt[$B.KW][i])}`)
                    }
                    for (let key of $B.make_js_iterator(keys_method(elt[$B.KW][i]))) {
                        add_key(key, $B.$call(getitem, key))
                    }
                }
            }
        }

        if (too_many_pos > 0) {
            var plural = positional_length == 1 ? '' : 's'
            var nb = positional_length + too_many_pos
            var report = positional_length
            if (defaults.length) {
                var nb_min = positional_length - defaults.length
                report = `from ${nb_min} to ${positional_length}`
                plural = 's'
            }
            $B.RAISE(_b_.TypeError,
                `${name}() takes ${report} positional argument` +
                `${plural} but ${nb} ${nb == 1 ? 'was' : 'were'} given`)
        }

        if (posonly_as_keywords) {
            $B.RAISE(_b_.TypeError,
                `${name}() got some positional-only arguments passed as keyword ` +
                `arguments: '${posonly_as_keywords.join(', ')}'`)
        }

        if (nb_formal == 0) {
            // form f(*args, **kw): ...
            return locals
        }

        // use default values
        if (filled_pos < nb_formal) {
            for (let key in def_obj) {
                if (! locals.hasOwnProperty(key)) {
                    locals[key] = def_obj[key]
                    filled_pos++
                }
            }

            if (filled_pos < nb_formal) {
                // Report error
                var missing_positional = []
                var missing_kwonly = []
                for (let i = 0; i < nb_formal; i++) {
                    let arg_name = arg_names[i]
                    if (! locals.hasOwnProperty(arg_name)) {
                        if (i < positional_length) {
                            missing_positional.push(`'${arg_name}'`)
                        } else {
                            missing_kwonly.push(`'${arg_name}'`)
                        }
                    }
                }
                var missing
                var missing_type
                var report
                if (missing_positional.length) {
                    missing = missing_positional
                    missing_type = 'positional'
                } else {
                    missing = missing_kwonly
                    missing_type = 'keyword-only'
                }
                var report = missing_names(missing)
                var nb_missing = missing.length
                var plural = nb_missing == 1 ? '' : 's'
                $B.RAISE(_b_.TypeError, name +
                    `() missing ${nb_missing} required ${missing_type} ` +
                    `argument${plural}: ${report}`)
            }
        }

        return locals
    }

    return parser
}


})(__BRYTHON__)