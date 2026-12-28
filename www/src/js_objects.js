"use strict";

(function($B) {

var _b_ = $B.builtins

function to_simple(value) {
    switch (typeof value) {
        case 'string':
        case 'number':
            return value
        case 'boolean':
            return value ? "true" : "false"
        case 'object':
            if (value === _b_.None) {
                return 'null'
            } else if (value instanceof Number) {
                return value.valueOf()
            } else if (value instanceof String) {
                return value.valueOf()
            }
            break
        default:
            $B.RAISE(_b_.TypeError, "keys must be str, int, " +
                "float, bool or None, not " + $B.class_name(value))
    }
}

$B.pyobj2structuredclone = function(obj, strict) {
    // If the Python object supports the structured clone algorithm, return
    // the result, else raise an exception
    // If "strict" is false, dictionaries with non-string keys are supported
    strict = strict === undefined ? true : strict
    if(typeof obj == "boolean" || typeof obj == "number" ||
            typeof obj == "string" || obj instanceof String){
        return obj
    } else if (obj === undefined || obj === null) {
        return null
    } else if ($B.exact_type(obj, _b_.float)) {
        return obj.value
    } else if (obj === _b_.None) {
        return null // _b_.None
    }else if(Array.isArray(obj) || $B.exact_type(obj, _b_.list) ||
            $B.exact_type(obj, _b_.tuple) ||
            $B.exact_type(obj, js_array)){
        let res = new Array(obj.length)
        for (var i = 0, len = obj.length; i < len; ++i) {
            res[i] = $B.pyobj2structuredclone(obj[i], strict)
        }
        return res
    } else if ($B.is_dict(obj)) {
        if (strict) {
            for (let [k, v] of $B.dict_key_values(obj)) {
                if (typeof k !== 'string') {
                    $B.RAISE(_b_.TypeError, "a dictionary with non-string " +
                        "keys does not support structured clone")
                }
            }
        }
        let res = {}
        for (let [k, v] of $B.dict_key_values(obj)) {
            res[to_simple(k)] = $B.pyobj2structuredclone(v, strict)
        }
        return res
    } else if ($B.is_big_int(obj)) {
        return $B.int_value(obj)
    } else if (Object.getPrototypeOf(obj).constructor === Object) {
        var res = {}
        for (var key in obj) {
            res[key] = $B.pyobj2structuredclone(obj[key], strict)
        }
        return res
    } else {
        return obj
    }
    $B.RAISE(_b_.TypeError, `cannot send '${$B.class_name(obj)}' object`)
}

$B.structuredclone2pyobj = function(obj) {
    if (obj === null) {
        // Not javascript.NULL here, unlike jsobj2pyobj: the structured clone
        // pair maps None to null on the way out, so this keeps that round trip
        // exact. Changing it is a separate question, with a visible cost for
        // whoever reads a postMessage or an IndexedDB record from JavaScript.
        return _b_.None
    } else if (obj === undefined) {
        return _b_.None
    } else if (typeof obj == "boolean") {
        return obj
    } else if (typeof obj == "bigint") {
        // A Python int above 2**53, which is what this is, was reaching the
        // TypeError at the end of the function: every other integer is a
        // number and took the branch below.
        return obj
    } else if (typeof obj == "string" || obj instanceof String) {
        return $B.String(obj)
    } else if (typeof obj == "number" || obj instanceof Number) {
        obj += 0 // convert to primitive
        return Number.isInteger(obj) ?
                   obj :
                   {
                       [$B.OB_TYPE]: _b_.float,
                       value: obj
                   }
    }else if(Array.isArray(obj) || $B.exact_type(obj, _b_.list) ||
            $B.exact_type(obj, _b_.tuple)){
        let res = _b_.list.$factory()
        for (var i = 0, len = obj.length; i < len; i++) {
            res.push($B.structuredclone2pyobj(obj[i]))
        }
        return res
    } else if (typeof obj == "object") {
        if (Object.getPrototypeOf(obj) === Object.prototype) {
            if (! $B.$isinstance(obj, $B.JSObj)) {
                return obj
            }
            // transform to Python dict
            let res = $B.empty_dict()
            for (var key in obj) {
                _b_.dict.$setitem(res, key, $B.structuredclone2pyobj(obj[key]))
            }
            return res
        } else {
            return obj
        }
    } else {
        $B.RAISE(_b_.TypeError, _b_.str.$factory(obj) +
            " does not support the structured clone algorithm")
    }
}

const JSOBJ = $B.JSOBJ = Symbol('JSOBJ')
const PYOBJ = $B.PYOBJ = Symbol('PYOBJ')
// The back-reference is held here rather than as a property on the JavaScript
// object: an own symbol key makes the object unusable as a WebIDL record, which
// is what `new Response(body, {headers})` and `new Headers(obj)` take.
const PYOBJ_MAP = $B.PYOBJ_MAP = new WeakMap()
// The Python function made for a JavaScript function, one per function and
// receiver, held here as well: a frozen, sealed or non-extensible receiver
// refuses a new property, and a new function was made on every read.
const JS_FUNCTIONS = new WeakMap()
const JS_METHODS = new WeakMap()

function* f(){}

var Generator = Object.getPrototypeOf(f())

var JSGenerator = $B.make_builtin_class('JavascriptGenerator')

JSGenerator.$factory = function(js_gen) {
    var res = {
        [$B.OB_TYPE]: JSGenerator,
        js_gen
    }
    $B.init_dict(res)
    return res
}

JSGenerator.tp_iter = function(self) {
    return self
}

JSGenerator.tp_iternext = function*(self){
    for (var item of self.js_gen) {
        yield jsobj2pyobj(item)
    }
}

// The methods of the Javascript generator, next(), return() and throw(), are
// read on it, as on any Javascript object: for and list() reached it, and
// gen.next() raised AttributeError
JSGenerator.tp_getattro = function(self, attr) {
    if (! attr.startsWith('__') && attr in self.js_gen) {
        return jsobj2pyobj(self.js_gen[attr], self.js_gen)
    }
    return _b_.object.tp_getattro(self, attr)
}

var jsobj2pyobj = $B.jsobj2pyobj = function(jsobj, _this) {
    // If _this is passed and jsobj is a function, the function is called
    // with built-in value `this` set to _this
    //
    // null keeps its identity so that a round trip through Python gives it
    // back; it is javascript.NULL on the Python side. undefined is Python's
    // None: JavaScript has two "nothing" values and Python has one, so pairing
    // None with undefined and keeping a name for null is what makes both
    // round trips exact. See pyobj2jsobj for the other direction.
    if (jsobj === null) {
        return null
    } else if (jsobj === undefined) {
        return _b_.None
    }

    // Immutable types
    switch (typeof jsobj) {
        case 'boolean':
            return jsobj

        case 'number':
             // convert JS numbers with no decimal to a Python int
             if (jsobj % 1 === 0) {
                 if (! Number.isSafeInteger(jsobj)) {
                     // Not jsobj.toString(), which writes the shortest decimal
                     // that reads back as this double: for 2 ** 60 that is
                     // 1152921504606847000, another integer, and from 1e21 up
                     // it is exponential notation, which BigInt() rejects
                     // outright. BigInt() reads the number itself, exactly.
                     return BigInt(jsobj)
                 }
                 return jsobj
             }
             // other numbers to Python floats
             return _b_.float.$factory(jsobj)

        case 'bigint':
            return jsobj

        case 'string':
            return $B.String(jsobj)
    }

    let pyobj = PYOBJ_MAP.get(jsobj)
    if (pyobj !== undefined) {
        return pyobj
    }

    if (Array.isArray(jsobj)) {
        return jsobj
    }

    // check if obj is an instance of Promise
    // cf. issue #2321
    // `then` is looked up without running a getter of that name
    var then
    for (var o = jsobj; o !== null && then === undefined; o = Object.getPrototypeOf(o)) {
        then = Object.getOwnPropertyDescriptor(o, 'then')
    }
    if (jsobj instanceof Promise || typeof then?.value == "function") {
        return jsobj
    }

    if (typeof jsobj === "function") {
        // A function that already carries a Brython type ([$B.OB_TYPE]) is already
        // a Python callable (e.g. a builtin_function_or_method such as `iter`);
        // return it unchanged instead of building a fresh JavascriptFunction
        // wrapper, which would lose its identity, __name__ and __module__.
        if (jsobj[$B.OB_TYPE] !== undefined) {
            return jsobj
        }
        // transform Python arguments to equivalent JS arguments
        _this = _this === undefined ? null : _this

        let made
        if (_this === null) {
            made = JS_FUNCTIONS
        } else if (typeof _this === 'object' || typeof _this === 'function') {
            made = JS_METHODS.get(_this)
            if (made === undefined) {
                made = new WeakMap()
                JS_METHODS.set(_this, made)
            }
        }
        const known = made?.get(jsobj)
        if (known !== undefined) {
            return known
        }

        var res = function() {
            var args = new Array(arguments.length),
                memo = new Map()
            for (var i = 0, len = arguments.length; i < len; ++i) {
                var arg = arguments[i]
                if (arg !== null && arg.constructor === Object && arg[$B.KW]) {
                    console.log(Error().stack)
                    $B.RAISE(_b_.TypeError,
                        'keyword arguments are not supported for ' +
                        'Javascript functions')
                }
                args[i] = pyobj2jsobj(arg, memo)
            }
            try {
                return jsobj2pyobj(jsobj.apply(_this, args))
            } catch (err) {
                throw $B.exception(err)
            }
        }

        made?.set(jsobj, res)

        res[JSOBJ] = jsobj
        Object.defineProperty(res, '$js_func',
            {value: jsobj})
        Object.defineProperty(res, '$infos', {
            value: {
                __name__: jsobj.name,
                __qualname__: jsobj.name
            },
            writable: true
        })
        let value = []
        value[$B.func_attrs.name] = jsobj.name
        value[$B.func_attrs.qualname] = jsobj.name
        Object.defineProperty(res, '$function_infos',
            {
                value,
                writable: true
            }
        )

        return res
    }

    let constructor
    try {
        constructor = jsobj.constructor
    } catch (err) {
        if (err.name !== 'SecurityError') {
            throw err
        }
        // window of another origin, or its location
        return make_window_proxy(jsobj)
    }

    if (constructor === Generator.constructor) {
        return JSGenerator.$factory(jsobj)
    }

    if (constructor?.name === 'Window' && jsobj.window === jsobj &&
            jsobj !== globalThis) {
        return make_window_proxy(jsobj)
    }

    if ($B.$isNode(jsobj)) {
        const res = $B.DOMNode.$factory(jsobj)
        PYOBJ_MAP.set(jsobj, res)
        res[JSOBJ] = jsobj
        return res
    }

    return jsobj
}

var pyobj2jsobj = $B.pyobj2jsobj = function(pyobj, memo) {
    // conversion of a Python object into a Javascript object

    // Immutable types
    switch (pyobj) {
        case true:
        case false:
            return pyobj
        case undefined:
            return undefined
        case null:
            // javascript.NULL
            return null
        case _b_.None:
            // None is JavaScript's undefined, the way undefined is None on
            // the way in. A JavaScript function handed a None used to receive
            // a Python object it could not use: JSON.stringify threw on the
            // cycle back to its class, a DOM property took the object itself.
            return undefined
    }

    if (memo && memo instanceof Map && memo.has(pyobj)) {
        return memo.get(pyobj)
    }
    // An application embedding Brython can convert some values itself; a
    // result other than undefined is used as the conversion. memo is passed
    // on, so that the application keeps the graph of the call too
    if ($B.pyobj2jsobj_hook !== undefined) {
        let converted = $B.pyobj2jsobj_hook(pyobj, memo)
        if (converted !== undefined) {
            return converted
        }
    }

    let _jsobj = pyobj[JSOBJ]
    if (_jsobj !== undefined) {
        return _jsobj
    }

    var klass = $B.get_class(pyobj)

    function has_type(cls, base) {
        return cls === base || $B.get_mro(cls).includes(base)
    }

    if (has_type(klass, $B.DOMNode)) {
        return pyobj
    }

    if (has_type(klass, _b_.list) || has_type(klass, _b_.tuple)) {
        // Python list : transform its elements. The result is a copy, which
        // JavaScript may change: it is not mapped back to the list
        var jsobj = []
        memo = memo ?? new Map()
        memo.set(pyobj, jsobj)
        for (var item of pyobj) {
            jsobj.push(pyobj2jsobj(item, memo))
        }
        delete jsobj[$B.OB_TYPE] // becomes a js_array
        return jsobj
    }

    if (has_type(klass, _b_.dict)) {
        // Python dictionaries are transformed into a Javascript object
        // whose attributes are the dictionary keys
        // Non-string keys are converted to strings by str(key). This will
        // affect Python dicts such as {"1": 'a', 1: "b"}, the result will
        // be the Javascript object {1: "b"}
        let jsobj = {}
        memo = memo ?? new Map()
        memo.set(pyobj, jsobj)
        for (let [k, v] of $B.dict_key_values(pyobj)) {
            if (typeof k !== "string") {
                k = _b_.str.$factory(k)
            }
            if (typeof v === 'function') {
                // set "this" to jsobj
                v.bind(jsobj)
            }
            jsobj[k] = pyobj2jsobj(v, memo)
        }
        pyobj[JSOBJ] = jsobj
        PYOBJ_MAP.set(jsobj, pyobj)
        return jsobj
    }

    if (has_type(klass, _b_.str)) {
        // Python strings are converted to the underlying value
        return pyobj.valueOf()
    }

    if ($B.is_big_int(pyobj)) {
        return $B.int_value(pyobj)
    }

    if (has_type(klass, _b_.float)) {
        // floats are implemented as
        // {__class__: _b_.float, value: <JS number>}
        return pyobj.value
    }

    if (klass === $B.function || klass === $B.method) {
        if(typeof pyobj == 'function' && pyobj.prototype &&
                pyobj.prototype.constructor === pyobj &&
                ! pyobj.$function_infos){
            // pyobj is a Javascript constructor - this happens with
            // javascript.extends. Cf. issue #1439
            return pyobj
        }
        // A bound method is a new object at each attribute read, so the same
        // method is cached on its instance and function
        let methods = klass === $B.method ? bound_methods(pyobj.im_self) : undefined
        if (methods !== undefined && methods.has(pyobj.im_func)) {
            return methods.get(pyobj.im_func)
        }
        if (pyobj.$is_async) {
            // issue 2251 : calling the Python async function in Javascript
            // returns a Promise
            let jsobj = function() {
                var res = pyobj.apply(null, arguments)
                return $B.coroutine.tp_funcs.send(res)
            }

            pyobj[JSOBJ] = jsobj
            PYOBJ_MAP.set(jsobj, pyobj)
            methods?.set(pyobj.im_func, jsobj)

            return jsobj
        }
        // Transform into a Javascript function
        let jsobj = function() {
            try {
                // transform JS arguments to Python arguments
                var args = new Array(arguments.length)
                for (var i = 0; i < arguments.length; ++i) {
                    args[i] = jsobj2pyobj(arguments[i])
                }
                // Apply Python arguments to Python function
                let res
                if(pyobj.prototype && pyobj.prototype.constructor === pyobj &&
                        ! pyobj.$function_infos){
                    res = new pyobj(...args)
                } else {
                    if (klass === $B.function) {
                        res = pyobj.apply(this, args)
                    } else {
                        // method
                        res = pyobj.im_func.call(this, pyobj.im_self, ...args)
                    }
                }
                // Return a Javascript result
                return pyobj2jsobj(res)
            } catch (err) {
                $B.handle_error(err)
            }
        }

        pyobj[JSOBJ] = jsobj
        PYOBJ_MAP.set(jsobj, pyobj)
        methods?.set(pyobj.im_func, jsobj)

        return jsobj
    }
    if (klass !== $B.JSObj && ! $B.$isinstance(pyobj, _b_.type) &&
            _b_.callable(pyobj)) {
        // an instance of a class that defines __call__
        let jsobj = function() {
            try {
                var args = new Array(arguments.length)
                for (var i = 0; i < arguments.length; ++i) {
                    args[i] = jsobj2pyobj(arguments[i])
                }
                return pyobj2jsobj($B.$call(pyobj, ...args))
            } catch (err) {
                $B.handle_error(err)
            }
        }
        pyobj[JSOBJ] = jsobj
        PYOBJ_MAP.set(jsobj, pyobj)
        return jsobj
    }
    return pyobj
}

const BOUND_METHODS = new WeakMap()

function bound_methods(self) {
    if (self === null || typeof self !== 'object') {
        return undefined
    }
    let methods = BOUND_METHODS.get(self)
    if (methods === undefined) {
        methods = new WeakMap()
        BOUND_METHODS.set(self, methods)
    }
    return methods
}

function convert_to_python(obj) {
    // same as pyobj2jsobj but
    // - converts Array to list and converts its items
    // - converts "raw" Object to dict and converts its values
    if (obj === null || obj === undefined) {
        return $B.jsobj2pyobj(obj)
    }
    if (obj[$B.OB_TYPE]) {
        // already a Python object
        return obj
    }
    if (Array.isArray(obj)) {
        return _b_.list.$factory(obj.map(convert_to_python))
    }
    if ($B.$isinstance(obj, $B.JSObj)) {
        if (typeof obj == 'number') {
            // float
            return $B.fast_float(obj)
        }
        var res = $B.empty_dict()
        for (var key in obj) {
            $B.str_dict_set(res, key, convert_to_python(obj[key]))
        }
        return res
    }
    return $B.jsobj2pyobj(obj)
}

function pyargs2jsargs(pyargs) {
    var args = new Array(pyargs.length)
    for (var i = 0, len = pyargs.length; i < len; i++) {
        var arg = pyargs[i]
        if(arg !== undefined && arg !== null &&
                arg[$B.KW] !== undefined &&
                ! $B.keyword_is_empty(arg[$B.KW])){
            // Passing keyword arguments to a Javascript function
            // raises a TypeError : since we don't know the
            // signature of the function, the result of Brython
            // code like foo(y=1, x=2) applied to a JS function
            // defined by function foo(x, y) can't be determined.
            //
            $B.RAISE(_b_.TypeError,
                "A Javascript function can't take " +
                    "keyword arguments")
        }

        args[i] = $B.pyobj2jsobj(arg)

    }
    return args
}

$B.JSClass = $B.make_builtin_class('JSClass', [_b_.type])

$B.JSClass.tp_getattro = function(self, attr) {
    if (attr == 'new') {
        return function() {
            var args = Array.from(arguments, arg => pyobj2jsobj(arg))
            let jsobj = new self.js_class(...args)
            return jsobj2pyobj(jsobj)
        }
    }
    var res = _b_.type.tp_getattro(self, attr)
    if (res !== $B.NULL) {
        return res
    }
    if (! self.js_class.hasOwnProperty(attr)) {
        return $B.NULL
    }
    return jsobj2pyobj(self.js_class[attr], self.jsobj)
}

$B.JSClass.tp_new = function(cls, args, kw) {
    var kls = _b_.type.tp_new(cls, args, kw)
    kls.js_class = kls.tp_bases[0].js_class
    return kls
}

function jsclass2pyclass(js_class) {
    // Create a Python class based on a Javascript class
    var cls = {
        [$B.OB_TYPE]: $B.JSClass,
        tp_bases: [],
        tp_name: js_class.name,
        tp_flags: $B.TPFLAGS.HEAPTYPE | $B.TPFLAGS.BASETYPE,
        js_class
    }
    $B.init_dict(cls)
    cls.tp_mro = $B.make_mro(cls)
    $B.set_to_dict(cls, '__new__',
        function(klass, ...args) {
            var res = {
                [$B.OB_TYPE]: klass
            }
            $B.init_dict(res)
            return res
        }
    )
    $B.set_to_dict(cls, '__init__',
        function(self, ...args) {
            self.jsobj = new cls.js_class(...args)
        }
    )
    $B.set_to_dict(cls, '__getattr__',
        function(self, attr) {
            return jsobj2pyobj(self.jsobj[attr], self.jsobj)
        }
    )
    $B.set_to_dict(cls, '__setattr__',
        function(self, attr, value) {
            self.jsobj[attr] = pyobj2jsobj(value)
        }
    )
    $B.make_new(cls)
    $B.make_init(cls)
    $B.make_setattr(cls)
    return cls
}


var js_iterator = $B.make_builtin_class('js_iterator')

js_iterator.tp_iternext = function*(self){
    for (var key of self.it) {
        yield key
    }
}

$B.set_func_names(js_iterator, 'builtins')

function dict_to_js(d) {
    var res = {}
    for (let [k, v] of $B.dict_key_values(d)) {
        if (typeof k !== 'string') {
            return $B.NULL
        }
        res[k] = pyobj2jsobj(v)
    }
    return res
}

function JSObj_eq(self, other) {
    if (typeof self !== 'object') {
        return false
    }
    // a JS object can compare to another JS object or a Python dictionary
    if ($B.is_dict(self)) {
        self = dict_to_js(self)
        if (self === $B.NULL) {
            return false
        }
    }
    if ($B.is_dict(other)) {
        other = dict_to_js(other)
        if (other === $B.NULL) {
            return false
        }
    }
    if (Object.keys(self).length !== Object.keys(other).length) {
        return false
    }
    for (var key in self) {
        if (! Object.hasOwn(other, key) || other[key] !== self[key]) {
            return false
        }
    }
    return true
    switch (typeof self) {
        case "string":
            return self == other
        case "object":
            if (self.__eq__ !== undefined) {
                return self.__eq__(other)
            }
            if (Object.keys(self).length !== Object.keys(other).length) {
                return false
            }
            if (self === other) {
                return true
            }
            for (var key in self) {
                if (! $B.rich_comp('__eq__', self[key], other[key])) {
                    return false
                }
            }
            return true
        case 'function':
            if (self.$js_func && other.$js_func) {
                return self.$js_func === other.$js_func
            }
            return self === other
        default:
            return self === other
    }
}


$B.JSObj = $B.make_builtin_class("JSObject")

$B.JSObj.$factory = jsobj2pyobj


$B.JSObj.nb_bool = function(self) {
    if (typeof self == 'object') {
        for (var key in self) {
            return true
        }
        return false
    }
    return !! self
}

$B.JSObj.sq_contains = function(self, key) {
    return key in self
}


$B.JSObj.tp_richcompare = function(self, other, op) {
    switch (op) {
        case '__eq__':
            return JSObj_eq(self, other)
        case '__ne__':
            var res = JSObj_eq(self, other)
            return res === _b_.NotImplemented ? res : ! res
        default:
            return _b_.NotImplemented
    }
}

$B.JSObj.tp_hash = function(self) {
    // must not be the same object as object.__hash__ because, since
    // JSObj.__eq__ is not the same as object.__eq__, JSObj instances
    // would be unhashable
    return _b_.object.tp_hash(self)
}

$B.JSObj.tp_iter = function(self) {
    return {
        [$B.OB_TYPE]: js_iterator,
        obj: self,
        it: Object.keys(self)[Symbol.iterator](),
        length: Object.keys(self).length
    }
}

// A plain object, of Object.prototype or of none, is a mapping of its own
// keys: len() counts them, and get(), keys(), items() and values() read them
// where the object has no member of that name, so that a Map, a Headers or
// any other object keeps its own methods.
function is_plain(obj) {
    if (obj === null || typeof obj != 'object') {
        return false
    }
    var proto = Object.getPrototypeOf(obj)
    return proto === Object.prototype || proto === null
}

$B.JSObj.mp_length = function(self) {
    if (! is_plain(self)) {
        $B.RAISE(_b_.TypeError, "object of type '" +
            $B.class_name(self) + "' has no len()")
    }
    return Object.keys(self).length
}

var plain_funcs = {
    get: function() {
        var $ = $B.args("get", 3, {self: null, key: null, _default: null},
                arguments, {_default: _b_.None})
        return Object.hasOwn($.self, $.key) ? jsobj2pyobj($.self[$.key]) :
            $._default
    },
    keys: function() {
        var $ = $B.args("keys", 1, {self: null}, arguments)
        return $B.$list(Object.keys($.self))
    },
    items: function() {
        var $ = $B.args("items", 1, {self: null}, arguments)
        return $B.$list(Object.keys($.self).map(
            key => $B.fast_tuple([key, jsobj2pyobj($.self[key])])))
    },
    values: function() {
        var $ = $B.args("values", 1, {self: null}, arguments)
        return $B.$list(Object.keys($.self).map(
            key => jsobj2pyobj($.self[key])))
    }
}

$B.JSObj.tp_getattro = function(_self, attr) {
    var test = false // attr == "dictB"
    if (test) {
        console.log("__ga__", _self, attr)
    }
    var res = _b_.object.tp_getattro(_self, attr, $B.NULL)
    if (test) {
        console.log(res)
    }
    if (res !== $B.NULL) {
        return res
    }

    var js_attr = _self[attr]
    if (js_attr == undefined && typeof _self == "function") {
        js_attr = _self.$js_func[attr]
    }
    if (test) {
        console.log('js_attr', js_attr, typeof js_attr,
            '\n is JS class ?', js_attr === undefined ? false :
            js_attr.toString().startsWith('class '))
    }
    if (js_attr === undefined) {
        if (typeof _self == 'object' && attr in _self) {
            // attr is in _self properties (possibly inherited) and the value
            // is `undefined`, which is None on the Python side like every
            // other undefined the bridge hands over
            return _b_.None
        }
        if (typeof _self.getNamedItem == 'function') {
            var res = _self.getNamedItem(attr)
            if (res !== undefined) {
                return jsobj2pyobj(res)
            }
        }
        if (is_plain(_self) && Object.hasOwn(plain_funcs, attr)) {
            return function() {
                return plain_funcs[attr](_self, ...arguments)
            }
        }
        var klass = $B.get_class(_self),
            class_attr = $B.search_in_mro(klass, attr, $B.NULL)
        if (class_attr !== $B.NULL) {
            if (test) {
                console.log('found in klass', class_attr)
            }
            if (typeof class_attr == "function") {
                return function() {
                    var args = new Array(arguments.length + 1)
                    args[0] = _self
                    for (var i = 0, len = arguments.length; i < len; i++) {
                        args[i + 1] = arguments[i]
                    }
                    return jsobj2pyobj(class_attr.apply(null, args))
                }
            } else {
                if (test) {
                    console.log('return class_attr', class_attr)
                }
                return class_attr
            }
        }
        return $B.NULL
    }
    if(typeof js_attr == 'function' &&
            js_attr.toString &&
            Function.prototype.toString.call(js_attr).startsWith('class ')){
        // Javascript class
        return jsclass2pyclass(js_attr)
    } else if (typeof js_attr === 'function') {
        // The second argument is the value passed as "this" when the JS
        // function is executed. If _self is a wrapper around a JS function,
        // pass the JS function, not the wrapper
        if (! js_attr.$infos && ! js_attr.$function_infos) {
            js_attr.$js_func = js_attr
        }
        return jsobj2pyobj(js_attr, _self.$js_func || _self)
    } else {
        if (test) {
            console.log('jsobj2pyobj on', js_attr)
        }
        var res = jsobj2pyobj(js_attr)
        if (test) {
            console.log('    res', res)
        }
        return res
    }
}

// A write Javascript refuses is an AttributeError, as Python says of an
// attribute it cannot set: a property with no setter, a read-only one, or a
// new one on an object that takes none, a frozen one. It was a
// JavascriptError. A TypeError the setter raises itself stays what it is. A
// TypeError is told by its name, which another context's has too
function refused_write(self, attr, err) {
    if (err?.name !== 'TypeError') {
        throw err
    }
    var klass = $B.class_name(self)
    for (var obj = self; obj !== null; obj = Object.getPrototypeOf(obj)) {
        var desc = Object.getOwnPropertyDescriptor(obj, attr)
        if (desc === undefined) {
            continue
        }
        if (desc.set) {
            throw err
        }
        if (desc.get) {
            $B.RAISE_ATTRIBUTE_ERROR(`property '${attr}' of '${klass}' ` +
                'object has no setter', self, attr)
        }
        if (! desc.writable) {
            $B.RAISE_ATTRIBUTE_ERROR(`attribute '${attr}' of '${klass}' ` +
                'objects is not writable', self, attr)
        }
        break
    }
    if (! Object.isExtensible(self)) {
        $B.RAISE_ATTRIBUTE_ERROR(`'${klass}' object has no attribute ` +
            `'${attr}' and no __dict__ for setting new attributes`, self, attr)
    }
    throw err
}

$B.JSObj.tp_setattro = function(self, attr, value) {
    if (value === $B.NULL) {
        delete self[attr]
        return
    }
    var js_value = $B.pyobj2jsobj(value)
    try {
        self[attr] = js_value
    } catch (err) {
        refused_write(self, attr, err)
    }
    return _b_.None
}

$B.JSObj.mp_subscript = function(_self, key) {
    if (typeof key == "string") {
        var res = $B.JSObj.tp_getattro(_self, key)
        if (res === $B.NULL) {
            $B.RAISE(_b_.KeyError, key)
        }
        return res
    } else if (typeof key == "number") {
        if (_self[key] !== undefined) {
            return jsobj2pyobj(_self[key])
        }
        if (typeof _self.length == 'number') {
            if((typeof key == "number" || typeof key == "boolean") &&
                    typeof _self.item == 'function'){
                var rank = $B.int_value(key)
                if (rank < 0) {
                    rank += _self.length
                }
                let res = _self.item(rank)
                if (res === null) {
                    $B.RAISE(_b_.IndexError, rank)
                }
                return jsobj2pyobj(res)
            }
        }
    }else if($B.exact_type(key, _b_.slice) &&
            typeof _self.item == 'function'){
        var _slice = _b_.slice.$conv_for_seq(key, _self.length)
        let res = new Array(Math.floor((_slice.stop - _slice.start) / _slice.step))
        let offset = 0
        for (var i = _slice.start; i < _slice.stop; i += _slice.step) {
            res[offset++] = _self.item(i)
        }
        return res
    }
    $B.RAISE(_b_.KeyError, key)
}

$B.JSObj.mp_ass_subscript = function() {
    return $B.JSObj.tp_setattro.apply(null, arguments)
}

$B.JSObj.tp_repr = function(self) {
    if (typeof self == 'number') {
        return self + ''
    }
    if(typeof self == 'function' && self.$js_func.name &&
            globalThis[self.$js_func.name] === self.$js_func){
        return `<function window.${self.$js_func.name}>`
    }
    var js_repr = Object.prototype.toString.call(self)
    return `<Javascript object: ${js_repr}>`
}

// str() of a Javascript object is the text it makes of itself, String()'s,
// when its toString is its own: a URL is its address, a Date its date, an
// Error its message. One whose toString is Object's, which says only its
// class, is told as repr() tells it, as Python's str() falls back on repr(),
// and so is an array, which Python reads as a list. The toString is looked up
// on the prototypes, not read: a proxy that answers any name would be asked
// for it. Object's is the one its root prototype holds, the prototype with
// none that has isPrototypeOf, in whichever context made the object
function own_text(obj) {
    if (Array.isArray(obj) || ArrayBuffer.isView(obj)) {
        return false
    }
    for (var o = obj; o !== null; o = Object.getPrototypeOf(o)) {
        var desc = Object.getOwnPropertyDescriptor(o, 'toString')
        if (desc !== undefined) {
            var objects = Object.getPrototypeOf(o) === null &&
                Object.hasOwn(o, 'isPrototypeOf')
            return typeof desc.value == 'function' && ! objects
        }
    }
    return false
}

$B.JSObj.tp_str = function(self) {
    if (typeof self == 'object' && self !== null && own_text(self)) {
        return String(self)
    }
    return _b_.repr(self)
}

var JSObj_funcs = $B.JSObj.tp_funcs = {}


JSObj_funcs.__dir__ = function(self) {
    var attrs = Object.keys(self)
    attrs = attrs.sort()
    return attrs
}

JSObj_funcs.__getattr__ = function(self, attr) {
    var test = false // attr == 'test'
    var js_attr = self[attr]
    if (js_attr == undefined && typeof self == "function") {
        js_attr = self.$js_func[attr]
    }
    if (test) {
        console.log('js_attr', js_attr, typeof js_attr,
            '\n is JS class ?', js_attr === undefined ? false :
            js_attr.toString().startsWith('class '))
    }
    if (js_attr === undefined) {
        if (typeof self == 'object' && attr in self) {
            // attr is in self properties (possibly inherited) and the value
            // is `undefined`, which is None on the Python side like every
            // other undefined the bridge hands over
            return _b_.None
        }
        if (typeof self.getNamedItem == 'function') {
            var res = self.getNamedItem(attr)
            if (res !== undefined) {
                return jsobj2pyobj(res)
            }
        }
    }
    if(typeof js_attr == 'function' &&
            js_attr.toString &&
            Function.prototype.toString.call(js_attr).startsWith('class ')){
        // Javascript class
        return jsclass2pyclass(js_attr)
    } else if (typeof js_attr === 'function') {
        // The second argument is the value passed as "this" when the JS
        // function is executed. If self is a wrapper around a JS function,
        // pass the JS function, not the wrapper
        if (! js_attr.$infos && ! js_attr.$function_infos) {
            js_attr.$js_func = js_attr
        }
        return jsobj2pyobj(js_attr, self.$js_func || self)
    } else {
        if (test) {
            console.log('jsobj2pyobj on', js_attr)
        }
        if (js_attr === undefined && ! Object.hasOwn(attr)) {
            return $B.NULL
        }
        var res = jsobj2pyobj(js_attr)
        if (test) {
            console.log('    res', res)
        }
        return res
    }
}

JSObj_funcs.bind = function(_self, evt, func) {
    // "bind" is an alias for "addEventListener"
    var js_func = function(ev) {
        try {
            return $B.$call(func, jsobj2pyobj(ev))
        } catch (err) {
            if (err[$B.OB_TYPE] !== undefined) {
                $B.handle_error(err)
            } else {
                try {
                    $B.$getattr($B.get_stderr(), "write")(err)
                } catch (err1) {
                    console.log(err)
                }
            }
        }
    }
    Object.defineProperty(_self, '$brython_events',
        {
            value: _self.$brython_events || {},
            writable: true
        }
    )
    if (_self.$brython_events) {
        _self.$brython_events[evt] = _self.$brython_events[evt] || []
        _self.$brython_events[evt].push([func, js_func])
    }

    _self.addEventListener(evt, js_func)

    return _b_.None
}

JSObj_funcs.bindings = function(_self) {
    var res = $B.empty_dict()
    if (_self.$brython_events) {
        for (var key in _self.$brython_events) {
            _b_.dict.$setitem(res, key,
                $B.fast_tuple(_self.$brython_events[key].map(x => x[0])))
        }
    }
    return res
}

JSObj_funcs.unbind = function(_self, evt, func) {
    if (! _self.$brython_events) {
        return _b_.None
    }
    if (! _self.$brython_events[evt]) {
        return _b_.None
    }
    var events = _self.$brython_events[evt]
    if (func === undefined) {
        // remove all event listeners for the event
        for (var item of events) {
            _self.removeEventListener(evt, item[1])
        }
        delete _self.$brython_events[evt]
    } else {
        for (var i = 0, len = events.length; i < len; i++) {
            if (events[i][0] === func) {
                _self.removeEventListener(evt, events[i][1])
                events.splice(i, 1)
            }
        }
        if (events.length == 0) {
            delete _self.$brython_events[evt]
        }
    }
}

JSObj_funcs.to_dict = function(_self) {
    // Returns a Python dictionary based on the underlying Javascript object
    if (typeof _self == 'function') {
        $B.RAISE(_b_.TypeError,
            "method 'to_dict()' not supported for functions")
    }
    var res = $B.empty_dict()
    for (var key in _self) {
        $B.str_dict_set(res, key, convert_to_python(_self[key]))
    }
    return res
}

$B.JSObj.tp_methods = ["__getattr__", "bind", "bindings", "unbind", "to_dict"]

$B.set_func_names($B.JSObj, "builtins")

// Windows other than the current one: parent, popup, iframe...
//
// If such a window has another origin, only a few of its attributes can be
// read: closed, location, postMessage()... Any other access raises a
// SecurityError, including those that Brython makes on Javascript objects, for
// instance to get their class. The same applies to the location of the window.
// A window can change origin when it navigates (a popup is on about:blank until
// its url is loaded), so all these windows are wrapped in a Python object,
// whatever their current origin. Cf. issue #2692

$B.WindowProxy = $B.make_builtin_class('WindowProxy', [$B.JSObj])

function make_window_proxy(jsobj) {
    let res = Object.create(null)
    res[$B.OB_TYPE] = $B.WindowProxy
    res[JSOBJ] = jsobj
    PYOBJ_MAP.set(jsobj, res)
    return res
}

function is_accessible(jsobj) {
    try {
        return jsobj[$B.OB_TYPE] === undefined
    } catch (err) {
        return false
    }
}

$B.WindowProxy.tp_getattro = function(self, attr) {
    let jsobj = self[JSOBJ]
    if (is_accessible(jsobj)) {
        return $B.$getattr(jsobj, attr, $B.NULL)
    }
    try {
        return jsobj2pyobj(jsobj[attr], jsobj)
    } catch (err) {
        return attr.startsWith('__') ? _b_.object.tp_getattro(self, attr) :
            $B.NULL
    }
}

$B.WindowProxy.mp_subscript = function(self, key) {
    if (typeof key != 'string') {
        return $B.JSObj.mp_subscript(self[JSOBJ], key)
    }
    let res = $B.WindowProxy.tp_getattro(self, key)
    if (res === $B.NULL) {
        $B.RAISE(_b_.KeyError, key)
    }
    return res
}

$B.WindowProxy.nb_bool = function() {
    return true
}

$B.WindowProxy.tp_richcompare = function(self, other, op) {
    return _b_.object.tp_richcompare(self, other, op)
}

$B.WindowProxy.tp_str = function(self) {
    return _b_.repr(self)
}

for (let slot of ['mp_ass_subscript', 'mp_length', 'sq_contains', 'tp_iter',
        'tp_repr', 'tp_setattro']) {
    $B.WindowProxy[slot] = function(self, ...args) {
        return $B.JSObj[slot](self[JSOBJ], ...args)
    }
}

$B.set_func_names($B.WindowProxy, "builtins")

$B.SizedJSObj = $B.make_builtin_class('SizedJavascriptObject', [$B.JSObj])

$B.SizedJSObj.sq_length = function(_self) {
    return _self.length
}

$B.set_func_names($B.SizedJSObj, 'builtins')

$B.IterableJSObj = $B.make_builtin_class('IterableJavascriptObject', [$B.JSObj])

$B.IterableJSObj.sq_contains = function(self, key) {
    if (self.contains !== undefined && typeof self.contains == 'function') {
        return self.contains(key)
    } else {
        for (var item of $B.IterableJSObj.tp_iter(self).it) {
            if ($B.is_or_equals(item, key)) {
                return true
            }
        }
        return false
    }
}

$B.IterableJSObj.tp_iter = function(self) {
    self.it = self[Symbol.iterator]()
    return self
}

$B.IterableJSObj.sq_length = function(self) {
    return self.length
}

$B.IterableJSObj.tp_iternext = function*(self){
    if (self.it === undefined) {
        // next(it) can be called without iter(it) first — __iter__ (tp_iter) is
        // what normally sets self.it, but __next__ must stand on its own.
        self.it = self[Symbol.iterator]()
    }
    for (var value of self.it) {
        yield jsobj2pyobj(value)
    }
}

$B.set_func_names($B.IterableJSObj, 'builtins')

/* js_array_iterator */

var js_array_iterator = $B.make_builtin_class('JSArray_iterator')

js_array_iterator.$factory = function(obj) {
    return {
        [$B.OB_TYPE]: js_array_iterator,
        it: obj[Symbol.iterator]()
    }
}

js_array_iterator.tp_iter = function(self) {
    return self
}

js_array_iterator.tp_iternext = function*(self){
    for (var item of self.it) {
        yield jsobj2pyobj(item)
    }
}

$B.set_func_names(js_array_iterator, 'builtins')


function make_conv(array) {
    if ($B.$isinstance(array, [_b_.list, _b_.tuple])) {
        return x => x
    } else {
        return x => jsobj2pyobj(x)
    }
}

function js_array_eq(self, other) {
    var conv_x = make_conv(self),
        conv_y = make_conv(other)
    if (self.length != other.length) {
        return false
    }
    for (var i = 0, len = self.length; i <len; i++) {
        if (! $B.is_or_equals(conv_x(self[i]), conv_y(other[i]))) {
            return false
        }
    }
    return true
}

function js_array_le(self, other) {
    var conv_x = make_conv(self),
        conv_y = make_conv(other)
    var i = 0
    // skip all items that compare equal
    while(i < self.length && i < other.length &&
            $B.is_or_equals(conv_x(self[i]), conv_y(other[i]))){
        i++
    }
    if (i == self.length) {
        // [1] <= [1, 2] is True
        return self.length <= other.length
    }
    if (i == other.length) {
        // [1, 2] <= [1] is false
        return false
    }
    // First different item: [1, x] <= [1, y] is x <= y
    return $B.rich_comp('__le__', conv_x(self[i]), conv_y(other[i]))
}

function js_array_lt(self, other) {
    var conv_x = make_conv(self),
        conv_y = make_conv(other)
    var i = 0
    // skip all items that compare equal
    while(i < self.length && i < other.length &&
            $B.is_or_equals(conv_x(self[i]), conv_y(other[i]))){
        i++
    }
    if (i == self.length) {
        // [1] < [1, 2] is True
        return self.length < other.length
    }
    if (i == other.length) {
        // [1, 2] < [1] is false
        return false
    }
    // First different item: [1, x] < [1, y] is x < y
    return $B.rich_comp('__lt__', conv_x(self[i]), conv_y(other[i]))
}


/* js_array : type of Javascript arrays */

var js_array = $B.js_array = $B.make_builtin_class('JavascriptArray',
    [$B.JSObj])


js_array.tp_richcompare = function(self, other, op) {
    if (! $B.$isinstance(other, [_b_.list, _b_.tuple, js_array])) {
        return _b_.NotImplemented
    }
    switch (op) {
        case '__eq__':
            return js_array_eq(self, other)
        case '__ne__':
            return ! js_array_eq(self, other)
        case '__lt__':
            return js_array_lt(self, other)
        case '__le__':
            return js_array_le(self, other)
        case '__ge__':
            return js_array_le(other, self)
        case '__gt__':
            return js_array_lt(other, self)
        default:
            return _b_.NotImplemented
    }
}

js_array.sq_concat = function(_self, other) { // __add__
    var res = _self.slice()
    if ($B.$isinstance(other, js_array)) {
        return _self.slice().concat(other)
    }
    for (var item of $B.make_js_iterator(other)) {
        res.push(pyobj2jsobj(item))
    }
    return res
}

js_array.mp_ass_subscript = function(self, key, value) {
    if (value === $B.NULL) {
        self.splice(key, 1)
    } else {
        self[key] = pyobj2jsobj(value)
    }
}

js_array.mp_length = function(self) {
    return self.length
}

js_array.mp_subscript = function(self, i) {
    if ($B.get_class(i) === _b_.slice) {
        // Slice support: items keep their JS-side representations (like
        // sq_concat does); access converts via jsobj2pyobj as usual.
        var indices = _b_.slice.tp_funcs.indices(i, self.length),
            start = indices[0],
            stop = indices[1],
            step = indices[2],
            res = []
        if (step > 0) {
            for (var k = start; k < stop; k += step) {
                res.push(self[k])
            }
        } else {
            for (var k = start; k > stop; k += step) {
                res.push(self[k])
            }
        }
        return res
    }
    i = $B.PyNumber_Index(i)
    if (i < 0) {
        i += self.length
    }
    return jsobj2pyobj(self[i])
}

js_array.sq_contains = function(self, item) {
    item = pyobj2jsobj(item)
    for (var x of self) {
        if ($B.is_or_equals(x, item)) {
            return true
        }
    }
    return false
}

js_array.nb_inplace_add = function(self, other) {
    if ($B.$isinstance(other, js_array)) {
        for (var item of other) {
            self.push(item)
        }
    } else {
        for (var item of $B.make_js_iterator(other)) {
            self.push($B.pyobj2jsobj(item))
        }
    }
    return self
}

js_array.tp_iter = function(self) {
    return js_array_iterator.$factory(self)
}

js_array.nb_multiply = function(self, nb) {
    var res = self.slice()
    for (var i = 1; i < nb; i++) {
        res = res.concat(self)
    }
    return res
}

js_array.tp_repr = function(self) {
    if ($B.repr.enter(self)) { // in py_utils.js
        return '[...]'
    }
    var _r = new Array(self.length),
        res

    for (var i = 0; i < self.length; ++i) {
        // Converted first, the way the iterator does it: an element is a
        // JavaScript value and make_str expects a Python one.
        _r[i] = $B.make_str(jsobj2pyobj(self[i]))
    }

    res = "[" + _r.join(", ") + "]"
    $B.repr.leave(self)
    return res
}

var js_array_funcs = js_array.tp_funcs = {}

js_array_funcs.append = function(self, x) {
    self.push(pyobj2jsobj(x))
    const pyobj = PYOBJ_MAP.get(self)
    if (pyobj) {
        pyobj.push(x)
    }
    return _b_.None
}

js_array_funcs.extend = function(self) {
    var $ = $B.args("extend", 2, {self: null, t: null}, arguments)
    var self = $.self,
        t = $.t
    for (var item of $B.make_js_iterator(t)) {
        self[self.length] = $B.pyobj2jsobj(item)
    }
    return _b_.None
}

// The list methods that read a Javascript array or change it in place, done
// by list's own, with the item converted as `in` converts it (sq_contains);
// a copy is a Javascript array.
js_array_funcs.count = function() {
    var $ = $B.args("count", 2, {self: null, x: null}, arguments)
    return _b_.list.tp_funcs.count($.self, pyobj2jsobj($.x))
}

js_array_funcs.index = function() {
    var missing = {},
        $ = $B.args("index", 4, {self: null, x: null, start: null, stop: null},
                arguments, {start: 0, stop: missing}),
        x = pyobj2jsobj($.x)
    return $.stop === missing ?
        _b_.list.tp_funcs.index($.self, x, $.start) :
        _b_.list.tp_funcs.index($.self, x, $.start, $.stop)
}

js_array_funcs.insert = function() {
    var $ = $B.args("insert", 3, {self: null, i: null, item: null}, arguments)
    return _b_.list.tp_funcs.insert($.self, $.i, pyobj2jsobj($.item))
}

js_array_funcs.remove = function() {
    var $ = $B.args("remove", 2, {self: null, x: null}, arguments)
    return _b_.list.tp_funcs.remove($.self, pyobj2jsobj($.x))
}

js_array_funcs.copy = function() {
    var $ = $B.args("copy", 1, {self: null}, arguments)
    return $.self.slice()
}

js_array_funcs.clear = function() {
    var $ = $B.args("clear", 1, {self: null}, arguments)
    $.self.length = 0
    return _b_.None
}

js_array_funcs.__reduce_ex__ = function(self, protocol) {
    // A JavascriptArray (a JS-side / C-extension list) is otherwise
    // unpicklable ("cannot pickle 'JavascriptArray' object"). Pickle it as a
    // plain list: (list, (items_tuple,)). The items go in a tuple so pickling
    // never recurses back into this method.
    var items = new Array(self.length)
    for (var i = 0; i < self.length; i++) {
        items[i] = jsobj2pyobj(self[i])
    }
    return $B.fast_tuple([_b_.list, $B.fast_tuple([$B.fast_tuple(items)])])
}

js_array.tp_methods = ["append", "extend", "count", "index", "insert", "remove",
    "copy", "clear", "__reduce_ex__"]

$B.set_func_names(js_array, 'javascript')


$B.get_jsobj_class = function(obj) {
    if (typeof obj == 'function') {
        return $B.JSObj
    }
    var proto = Object.getPrototypeOf(obj)
    if (proto === null) {
        return $B.JSObj
    }
    if (proto[Symbol.iterator] !== undefined) {
        return $B.IterableJSObj
    } else if (Object.getOwnPropertyNames(proto).indexOf('length') > -1) {
        return $B.SizedJSObj
    }
    return $B.JSObj
}
// Class used as a metaclass for Brython classes that inherit a Javascript
// constructor
$B.JSMeta = $B.make_builtin_class("JSMeta", [_b_.type])

$B.JSMeta.tp_call = function(cls) {
    // Create an instance of a class that inherits a Javascript contructor
    console.log('create', cls)
    var extra_args = new Array(arguments.length-1),
        klass = arguments[0]
    for (var i = 1, len = arguments.length; i < len; i++) {
        extra_args[i-1] = arguments[i]
    }
    var new_func = _b_.type.tp_getattro(klass, "__new__")
    // create an instance with __new__
    var instance = new_func.apply(null, arguments)
    if (instance instanceof cls.__mro__[0].$js_func) {
        // call __init__ with the same parameters
        var init_func = _b_.type.tp_getattro(klass, "__init__")
        if (init_func !== _b_.object.__init__) {
            // object.__init__ is not called in this case (it would raise an
            // exception if there are parameters).
            var args = [instance].concat(extra_args)
            init_func.apply(null, args)
        }
    }
    return instance
}

$B.JSMeta.tp_getattro = function(cls, attr) {
    if (cls[attr] !== undefined) {
        return cls[attr]
    } else if ($B.JSMeta[attr] !== undefined) {
        if (attr == '__new__') {
            return function() {
                var res = new cls.$js_func(...Array.from(arguments).slice(1))
                res[$B.OB_TYPE] = cls
                return res
            }
        }
        return $B.JSMeta[attr]
    } else {
        // Search in type
        return _b_.type.tp_getattro(cls, attr)
    }
}

$B.JSMeta.__init_subclass__ = function() {
    // do nothing
}

$B.JSMeta.tp_new = function(cls, args, kw) {
    // Creating a class that inherits a Javascript class A must return
    // another Javascript class B that extends A
    var metaclass = cls
    var [class_name, bases, cl_dict] = args
    var body = `
    var _b_ = __BRYTHON__.builtins
    return function() {
        var init_func = $B.str_dict_get(cl_dict, '__init__')
        if (init_func !== $B.NULL) {
            var args = [this]
            for (var i = 0, len = arguments.length; i < len; i++) {
                args.push(arguments[i])
            }
            init_func.apply(this, args)
        } else {
            return new bases[0].$js_func(...arguments)
        }
    }`
    var proto = bases[0].$js_func.prototype
    if (proto instanceof Node) {
        $B.RAISE(_b_.TypeError, `class ${class_name} cannot inherit ` +
            `a subclass of Node`)
    }
    var new_js_class = Function('cl_dict', 'bases', body)(cl_dict, bases)
    new_js_class.prototype = Object.create(bases[0].$js_func.prototype)
    new_js_class.prototype.constructor = new_js_class
    Object.defineProperty(new_js_class, '$js_func',
                          {value: bases[0].$js_func})
    new_js_class[$B.OB_TYPE] = $B.JSMeta
    new_js_class.tp_bases = [bases[0]]
    new_js_class.__mro__ = [bases[0], _b_.object]
    new_js_class.__qualname__ = new_js_class.__name__ = class_name
    new_js_class.$is_js_class = true
    for (let [k, v] of $B.dict_key_values(cl_dict)) {
        new_js_class[k] = v
    }
    return new_js_class
}

$B.set_func_names($B.JSMeta, "builtins")

$B.JSConstructor = $B.make_builtin_class('JavascriptConstructor', [_b_.type])

$B.JSConstructor.tp_call = function(self, ...args) {
    var js_constr = self.tp_bases[0][$B.JSOBJ]
    return jsobj2pyobj(new js_constr(...args))
}


$B.JSFunction = $B.make_builtin_class('JavascriptFunction')

$B.JSFunction.tp_getattro = function(self, attr) {
    if (attr === '__name__' || attr === '__qualname__') {
        // A JS function has a `.name`, not `.__name__`; expose it so
        // str()/repr() and introspection (e.g. unittest.assertRaises
        // naming the callable) don't crash with AttributeError on a
        // bare JS function.
        var jsf = self[JSOBJ] || self
        if (jsf && typeof jsf.name === 'string' && jsf.name) {
            return jsf.name
        }
    }
    if (self[JSOBJ] && self[JSOBJ][attr] !== undefined) {
        return jsobj2pyobj(self[JSOBJ][attr], self[JSOBJ])
    }
    return _b_.object.tp_getattro(self, attr)
}

$B.JSFunction.tp_descr_get = function(self, obj) {
    if (obj === $B.NULL) {
        return self
    }
    return $B.$call($B.method, self, obj)
}


$B.JSFunction.tp_call = function(self, ...args) {
    return self(...args)
}

$B.JSFunction.tp_new = function(cls, args, kw) {
    var [name, bases, dict] = args
    var cls = {
        [$B.OB_TYPE]: $B.JSConstructor,
        tp_name: name,
        tp_bases: bases
    }
    $B.set_dict(cls, dict)
    cls.tp_mro = [cls, _b_.object]
    return cls
}

var JSFunction_funcs = $B.JSFunction.tp_funcs = {}

JSFunction_funcs.__getattr__ = function(self, attr) {
    return self[attr] ?? $B.NULL
}

JSFunction_funcs.new = function(self, ...args) {
    var new_func
    var attr = 'new'
    args = pyargs2jsargs(args)
    if (self.$js_func) {
        return new self.$js_func(...args)
    } else {
        return new self(...args)
    }
    Object.defineProperty(new_func, '$infos',
        {
            value: {
                __name__: attr,
                __qualname__: attr
            },
            writable: true
        }
    )
    let value = []
    value[$B.func_attrs.__name__] = attr
    value[$B.func_attrs.__qualname__] = attr
    Object.defineProperty(new_func, '$function_infos',
        {
            value,
            writable: true
        }
    )
    new_func[$B.OB_TYPE] = $B.builtin_function_or_method
    new_func.__name__ = 'new'
    return new_func
}

$B.JSFunction.tp_methods = ["__getattr__", "new"]

})(__BRYTHON__);


