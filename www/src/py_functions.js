"use strict";
(function($B) {

var _b_ = $B.builtins

//classmethod() (built in class)
var classmethod = _b_.classmethod

classmethod.$factory = function(func) {
    $B.check_nb_args_no_kw('classmethod', 1, arguments)
    var res = {
        [$B.OB_TYPE]: classmethod,
        cm_callable: func
    }
    $B.init_dict(res)
    return res
}

/* classmethod start */
_b_.classmethod.tp_repr = function(self) {
    return `<classmethod(${_b_.repr(self.cm_callable)})>`
}

_b_.classmethod.tp_descr_get = function(self, obj, type) {
    if (! self.hasOwnProperty("cm_callable")) {
        $B.RAISE(_b_.RuntimeError, "uninitialized classmethod object")
    }
    if (type === undefined) {
        type = $B.get_class(obj)
    }
    return $B.$call($B.method, self.cm_callable, type)
}

_b_.classmethod.tp_init = function(self, func) {
    self.cm_callable = func
}

_b_.classmethod.tp_new = function(cls, args, kw) {
    var res = {
        [$B.OB_TYPE]: cls
    }
    $B.init_dict(res)
    return res
}

var classmethod_funcs = _b_.classmethod.tp_funcs = {}

classmethod_funcs.__annotate___get = function(self) {

}

classmethod_funcs.__annotate___set = function(self) {

}

classmethod_funcs.__annotations___get = function(self) {

}

classmethod_funcs.__annotations___set = function(self) {

}

classmethod_funcs.__class_getitem__ = $B.$class_getitem

classmethod_funcs.__isabstractmethod___get = function(self) {
    var res = $B.get_from_dict(self.cm_callable, '__isabstractmethod__', $B.NULL)
    if (res === $B.NULL) {
        return false
    }
    return res
}

classmethod_funcs.__isabstractmethod___set = _b_.None

_b_.classmethod.classmethods = ["__class_getitem__"]

_b_.classmethod.tp_members = [
    ["__func__", $B.TYPES.OBJECT, "cm_callable", 1],
    ["__wrapped__", $B.TYPES.OBJECT, "cm_callable", 1]
]

_b_.classmethod.tp_getset = ["__isabstractmethod__", "__annotations__", "__annotate__"]

/* classmethod end */

$B.set_func_names(classmethod, "builtins")

// staticmethod() built in function
var staticmethod = _b_.staticmethod

staticmethod.$factory = function(callable) {
    let self = staticmethod.tp_new(staticmethod, [callable])
    staticmethod.tp_init(self, callable)
    return self
}

/* staticmethod start */
_b_.staticmethod.tp_repr = function(self) {
    return `<staticmethod(${_b_.repr(self.sm_callable)})>`
}

_b_.staticmethod.tp_call = function(self, ...args) {
    return $B.$call(self.sm_callable, ...args)
}

_b_.staticmethod.tp_descr_get = function(self) {
    return self.sm_callable
}

_b_.staticmethod.tp_init = function(self, callable) {
    self.sm_callable = callable
    for (let attr of ['__name__', '__qualname__', '__doc__']) {
        $B.set_to_dict(self, attr, $B.$getattr(callable, attr, $B.NULL))
    }
}

_b_.staticmethod.tp_new = function(cls, args, kw) {
    let res = {
        [$B.OB_TYPE]: cls,
        sm_callable: _b_.None
    }
    $B.init_dict(res)
    return res
}

var staticmethod_funcs = _b_.staticmethod.tp_funcs = {}

staticmethod_funcs.__annotate___get = function(self) {

}

staticmethod_funcs.__annotate___set = function(self) {

}

staticmethod_funcs.__annotations___get = function(self) {

}

staticmethod_funcs.__annotations___set = function(self) {

}

staticmethod_funcs.__class_getitem__ = $B.$class_getitem

staticmethod_funcs.__dict___get = function(self) {
    return $B.get_dict(self)
}

staticmethod_funcs.__dict___set = function(self) {

}

staticmethod_funcs.__isabstractmethod___get = function(self) {
    var res = $B.get_from_dict(self.sm_callable, '__isabstractmethod__', $B.NULL)
    if (res === $B.NULL) {
        return false
    }
    return res
}

staticmethod_funcs.__isabstractmethod___set = _b_.None

_b_.staticmethod.classmethods = ["__class_getitem__"]

_b_.staticmethod.tp_members = [
    ["__func__", $B.TYPES.OBJECT, "sm_callable", 1],
    ["__wrapped__", $B.TYPES.OBJECT, "sm_callable", 1]
]

_b_.staticmethod.tp_getset = ["__isabstractmethod__", "__dict__", "__annotations__", "__annotate__"]

/* staticmethod end */

$B.set_func_names(staticmethod, "builtins")


/* builtin_function_or_method start */
$B.builtin_function_or_method.tp_richcompare = function(self, other, op) {
    if((op != '__eq__' && op != '__ne__') ||
            ! $B.$isinstance(self, $B.builtin_function_or_method) ||
            ! $B.$isinstance(other, $B.builtin_function_or_method)){
        return _b_.NotImplemented
    }
    let res
    if (self === other) {
        res = true
    } else if( self.m_self === undefined || other.m_self === undefined) {
        res = false
    } else {
        res = self.m_self === other.m_self &&
                  self.ml && other.ml
                  && self.ml.ml_name === other.ml.ml_name
    }
    return op == '__eq__' ? res : ! res
}

$B.builtin_function_or_method.tp_repr = function(self) {
    if (self.m_self) {
        return `<built-in method ${self.ml.ml_name} ` +
            `of ${$B.class_name(self.m_self)} object>`
    } else {
        var name = self.$function_infos[$B.func_attrs.__name__]
        return `<built-in function ${name}>`
    }
}

$B.builtin_function_or_method.tp_hash = function(self) {
    return _b_.object.tp_hash(self)
}

$B.builtin_function_or_method.tp_call = function(self, ...args) {
    return self(...args)
}

var builtin_function_or_method_funcs = $B.builtin_function_or_method.tp_funcs = {}

builtin_function_or_method_funcs.__name___get = function(self) {
    if (self.$function_infos === undefined) {
        console.log('no function infos', self)
    }
    return self.$function_infos[$B.func_attrs.__name__]
}

builtin_function_or_method_funcs.__name___set = _b_.None

builtin_function_or_method_funcs.__doc___get = function(self) {
    // set by builtins_docstrings.js
    return self.__doc__ ?? _b_.None
}

builtin_function_or_method_funcs.__doc___set = _b_.None

builtin_function_or_method_funcs.__qualname___get = function(self) {
    return self.$function_infos[$B.func_attrs.__qualname__]

}

builtin_function_or_method_funcs.__qualname___set = _b_.None

builtin_function_or_method_funcs.__reduce__ = function(self) {
    $B.meth_noargs('builtin_function_or_method.__reduce__', arguments)
    var name = self.ml ? self.ml.ml_name :
        self.$function_infos[$B.func_attrs.__name__]
    if(self.m_self !== undefined && self.m_self !== null &&
            ! $B.$isinstance(self.m_self, $B.module)){
        return $B.fast_tuple([_b_.getattr,
            $B.fast_tuple([self.m_self, name])])
    }
    return name
}

builtin_function_or_method_funcs.__self___get = function(self) {
    return self.m_self
}

builtin_function_or_method_funcs.__self___set = _b_.None

builtin_function_or_method_funcs.__text_signature___get = function(self) {
    return self.__text_signature__ ?? _b_.None
}

builtin_function_or_method_funcs.__text_signature___set = function(self) {

}

$B.builtin_function_or_method.tp_methods = ["__reduce__"]

$B.builtin_function_or_method.tp_members = [
    ["__module__", $B.TYPES.OBJECT, "m_module", 0]
]

$B.builtin_function_or_method.tp_getset = [
    "__doc__", "__name__", "__qualname__", "__self__", "__text_signature__"
]

/* builtin_function_or_method end */

$B.set_func_names($B.builtin_function_or_method, "builtins")

// add attributes to native Function

function doc_set(f, value) {
    $B.check_infos(f)
    f.$infos.__doc__ = value
}

function module_get(f) {
    $B.check_infos(f)
    return f.$infos.__module__
}

function module_set(f, value) {
    $B.check_infos(f)
    f.$infos.__module__ = value
}

function name_get(f) {
    $B.check_infos(f)
    return f.$infos.__name__
}

function name_set(f, value) {
    $B.check_infos(f)
    if (! $B.is_str(value)) {
        $B.RAISE(_b_.TypeError,
            '__name__ must be set to a string object')
    }
    f.$infos.__name__ = value
}

function qualname_get(f) {
    $B.check_infos(f)
    return f.$infos.__qualname__
}

function qualname_set(f, value) {
    $B.check_infos(f)
    if (! $B.is_str(value)) {
        $B.RAISE(_b_.TypeError,
            '__qualname__ must be set to a string object')
    }
    f.$infos.__qualname__ = value
}

function type_params_get(f) {
    $B.check_infos(f)
    return f.$infos.__type_params__
}
function type_params_set(f, value) {
    $B.check_infos(f)
    if (! $B.is_tuple(value)) {
        $B.RAISE(_b_.TypeError,
            'TypeError: __type_params__ must be set to a tuple')
    }
    f.$infos.__type_params__ = value
}

function globals_get(f) {
    $B.check_infos(f)
    return $B.obj_dict($B.imported[f.$infos.__module__])
}

$B.function.$factory = function() {
    var $ = $B.args('FunctionType', 2, {code: null, globals: null},
                arguments, null, null, 'kw')
    var code = $.code
    var __name__ = $B.str_dict_get($.kw, 'name', code.co_name) // function name
    var frame = $B.frame_obj.frame
    var gname = $B.str_dict_get($.globals, '__name__', frame[2])
    var globals_name = 'locals_' + gname.replace(/[^\w$]/g, '_')
    var globals_name = 'locals_' + __name__
    var __file__ = frame.__file__
    var func = new Function('$B', '_b_', '__file__', globals_name, 'return ' + code.co_code)
    var f = func($B, _b_, __file__, $.globals)
    $B.set_function_infos(f,
        {
            __name__,
            __qualname__: frame[2] + '.' + __name__
        }
    )
    var kwargs = $.kw
    if (kwargs.hasOwnProperty('argdefs')) {
        $B.set_function_attr(f, '__defaults__', kwargs.argdefs)
    }
    if (kwargs.hasOwnProperty('kwdefaults')) {
        $B.set_function_attr(f, '__kwdefaults__', kwargs.kwdefaults)
    }
    return f
}

/* function start */
$B.function.tp_repr = function(self) {
    if (self.$function_infos) {
        return `<function ${self.$function_infos[$B.func_attrs.__qualname__]}>`
    } else if (self.$infos === undefined) {
        return '<function ' + self.name + '>'
    } else {
        return '<function ' + self.$infos.__qualname__ + '>'
    }
}

$B.function.tp_call = function(self, ...args) {
    return self(...args)
}

$B.function.tp_descr_get = function(self, obj) {
    if (obj === $B.NULL) {
        return self
    }
    return $B.$call($B.method, self, obj)
}

$B.function.tp_new = function(cls, args, kw) {
    var f = $B.function.$factory(...args)
    f.cls = cls
    return f
}

var function_funcs = $B.function.tp_funcs = {}

function_funcs.__annotate___get = function(self) {
    return self.__annotate__ ?? _b_.None
}

function_funcs.__annotate___set = function(self, value) {
    self.__annotate__ = value
}

function_funcs.__annotations___get = function(self) {
    $B.check_infos(self)
    if (self.__annotations__ !== undefined) {
        return self.__annotations__
    } else {
        if (self.__annotate__ === _b_.None) {
            return self.__annotations__ = $B.empty_dict()
        } else {
            return self.__annotations__ = self.__annotate__(1)
        }
    }
}

function_funcs.__annotations___set = function(self, value) {
    $B.check_infos(self)
    if (! $B.is_dict(value)) {
        $B.RAISE(_b_.TypeError,
            '__annotations__ must be set to a dict object')
    }
    self.__annotations__ = value
}

function_funcs.__builtins___get = function(self) {
    $B.check_infos(self)
    if (self.$infos && self.$infos.__globals__) {
        return _b_.dict.$getitem(self.$infos.__globals__, '__builtins__')
    }
    return $B.obj_dict(_b_)
}

function_funcs.__builtins___set = _b_.None

function_funcs.__closure___get = function(self) {
    if (self.$closure) {
        return self.$closure
    }
    var free_vars = self.$function_infos[$B.func_attrs.free_vars]
    if (free_vars === undefined || free_vars.length == 0) {
        return _b_.None
    }
    var cells = []
    for (var i = 0; i < free_vars.length; i++) {
        try {
            cells.push($B.cell.$factory($B.$check_def_free(free_vars[i])))
        } catch (err) {
            // empty cell
            cells.push($B.cell.$factory(_b_.None))
        }
    }
    return $B.fast_tuple(cells)
}

function_funcs.__closure___set = _b_.None

function_funcs.__code___get = function(self) {
    $B.check_infos(self)
    if (self.$code_object !== undefined) {
        return self.$code_object
    }
    var res = {
        [$B.OB_TYPE]: $B.code
    }
    $B.init_dict(res)
    for (var attr in self.$infos.__code__) {
        res[attr] = self.$infos.__code__[attr]
    }
    res.co_name = self.$infos.__name__
    res.co_filename = self.$infos.__code__.co_filename
    res.co_code = self + "" // Javascript source code
    return self.$code_object = res
}

function_funcs.__code___set = function(self, value) {
    $B.check_infos(self)
    if (! $B.$isinstance(value, $B.code)) {
        $B.RAISE(_b_.TypeError,
            '__code__ must be set to a code object')
    }
    self.$infos.__code__ = value
    self.$code_object = value
}

function_funcs.__defaults___get = function(self) {
    $B.check_infos(self)
    return self.$infos.__defaults__
}

function_funcs.__defaults___set = function(self, value) {
    $B.check_infos(self)
    if (value === _b_.None) {
        value = []
    } else if (! $B.is_tuple(value)) {
        $B.RAISE(_b_.TypeError,
            "__defaults__ must be set to a tuple object")
    }
    self.$infos.__defaults__ = value
    self.$function_infos[$B.func_attrs.__defaults__] = value
    // Make a new version of arguments parser
    $B.reset_args_parser(self) // in arguments_parsers.js
}

function_funcs.__dict___get = function(self) {
    return $B.get_dict(self)
}

function_funcs.__dict___set = function(self, value) {
    if (value === $B.NULL) {
        $B.RAISE(_b_.TypeError, "cannot delete __dict__")
    }
    if (! $B.is_dict(value)) {
        $B.RAISE(_b_.TypeError,
            `__dict__ must be set to a dictionary, not a ` +
            `'${$B.class_name(value)}'`
        )
    }
    $B.set_dict(self, value)
}

function_funcs.__doc___get = function(self) {
    return self.$function_infos[$B.func_attrs.__doc__]
}

function_funcs.__doc___set = function(self, value) {
    self.$function_infos[$B.func_attrs.__doc__] = value
}

function_funcs.__kwdefaults___get = function(self) {
    $B.check_infos(self)
    return self.$infos.__kwdefaults__
}

function_funcs.__kwdefaults___set = function(self, value) {
    $B.check_infos(self)
    if (value == _b_.None) {
        value = $B.empty_dict()
    } else if (! $B.is_dict(value)) {
        $B.RAISE(_b_.TypeError,
            '__kwdefaults__ must be set to a dict object')
    }
    self.$infos.__kwdefaults__ = value
    var kwd = {}
    for (let [k, v] of $B.dict_key_values(value)) {
        kwd[k] = v
    }
    self.$function_infos[$B.func_attrs.__kwdefaults__] = kwd
    // Make a new version of arguments parser
    $B.reset_args_parser(self) // in arguments_parsers.js
}

function_funcs.__name___get = function(self) {
    return self.$function_infos[$B.func_attrs.__name__]
}

function_funcs.__name___set = function(self, value) {
    self.$function_infos[$B.func_attrs.__name__] = value
}

function_funcs.__qualname___get = function(self) {
    return self.$function_infos[$B.func_attrs.__qualname__]
}

function_funcs.__qualname___set = function(self, value) {
    self.$function_infos[$B.func_attrs.__qualname__] = value
}

function_funcs.__type_params___get = function(self) {
    var res = self.$function_infos[$B.func_attrs.__type_params__]
    return $B.fast_tuple(res)
}

function_funcs.__type_params___set = function(self, value) {
    self.$function_infos[$B.func_attrs.__type_params__] = value
}

$B.function.tp_getset = [
    "__code__", "__defaults__", "__kwdefaults__", "__annotations__",
    "__annotate__", "__dict__", "__name__", "__qualname__", "__type_params__",
    // the following are members in CPython
    "__builtins__", "__closure__", "__doc__"
]

$B.function.tp_members = [
    ['__globals__', $B.TYPES.OBJECT, "func_globals", 1],
    ['__module__', $B.TYPES.OBJECT, "func_module", 0]
]

/* function end */

$B.set_func_names($B.function, "builtins")

$B.set_func_attrs = function(f, frame, module) {
    f.func_globals = $B.obj_dict(frame[3])
    f.func_module = module
}

$B.check_infos = function(f) {
    if (! f.$infos) {
        if (f.$function_infos) {
            $B.make_function_infos(f, ...f.$function_infos)
        } else {
            console.log('no $infos, no $function_infos')
        }
    }
}

$B.make_function_infos = function(f, __module__, co_name, co_qualname,
        co_filename, __defaults__, __kwdefaults__, __doc__, arg_names,
        vararg, kwarg,
        co_argcount, co_firstlineno,
        co_flags, co_freevars, co_kwonlyargcount,
        co_posonlyargcount, locals,
        annotations, type_params
        ){
    f.$is_func = true
    f.$args_parser = $B.make_args_parser_and_parse
    if (co_flags & $B.COMPILER_FLAGS.COROUTINE) {
        f.$is_async = true
    }
    __defaults__ = __defaults__ === _b_.None ? [] : __defaults__
    __defaults__[$B.OB_TYPE] = _b_.tuple
    __kwdefaults__ = __kwdefaults__ === _b_.None ? _b_.None :
        _b_.dict.$from_js(__kwdefaults__)
    f.$infos = {__module__,
        __defaults__, __kwdefaults__, __doc__, arg_names,
        vararg, kwarg}
    f.$infos.__name__ = co_name
    f.$infos.__qualname__ = co_qualname
    type_params = type_params ?? []
    type_params[$B.OB_TYPE] = _b_.tuple
    f.$infos.__type_params__ = type_params
    co_freevars = co_freevars ?? []
    co_freevars[$B.OB_TYPE] = _b_.tuple
    let co_varnames = arg_names.slice()
    if (vararg) {
        co_varnames.push(vararg)
    }
    if (kwarg) {
        co_varnames.push(kwarg)
    }
    co_varnames = co_varnames.concat(locals)
    co_varnames[$B.OB_TYPE] = _b_.tuple
    if (annotations) {
        // passed with 'from __future__ import annotations'
        f.__annotations__ = _b_.dict.$literal(annotations)
    }
    f.$infos.__code__ = {co_argcount, co_filename, co_firstlineno,
        co_flags, co_freevars, co_kwonlyargcount, co_name,
        co_nlocals: co_varnames.length,
        co_posonlyargcount, co_qualname, co_varnames
        }
    f.$infos.__code__.co_positions = () => $B.$list([])
    f.$infos.__code__.co_positions[$B.OB_TYPE] = $B.function
    $B.init_dict(f.$infos)
}

})(__BRYTHON__);