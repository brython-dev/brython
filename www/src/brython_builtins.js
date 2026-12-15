"use strict";
var __BRYTHON__ = globalThis.__BRYTHON__ || {}  // global object with brython built-ins

try {
    // "async function*" is not supported in old versions of Microsoft Edge
    eval("async function* f(){}")
} catch (err) {
    console.warn("Your browser is not fully supported. If you are using " +
        "Microsoft Edge, please upgrade to the latest version")
}

// for code that requires RegExp.escape (cf. issue #2686)
if (! Object.hasOwn(RegExp, 'escape')) {
    RegExp.escape = function(str) {
        return str.replace(/[/\-\\^$*+?.()|[\]{}]/g, '\\$&')
    }
}

// discussion #2696
if (! Object.hasOwn(Set.prototype, 'difference')) {
    Set.prototype.difference = function(self, other) {
        var res = new Set()
        for (var item of self) {
            if (! other.has(item)) {
                res.add(item)
            }
        }
        return res
    }
}

(function($B) {

// Detect whether we are in a Web Worker
$B.isWebWorker = ('undefined' !== typeof WorkerGlobalScope) &&
                  ("function" === typeof importScripts) &&
                  (navigator instanceof WorkerNavigator)

$B.isNode = (typeof process !=='undefined') && (process.release.name === 'node')
    && (process.__nwjs !== 1)


var has_storage = typeof(Storage) !== "undefined"
if (has_storage) {
    $B.has_local_storage = false
    // add attributes local_storage and session_storage
    try {
        if (localStorage) {
            $B.local_storage = localStorage
            $B.has_local_storage = true
        }
    } catch (err) {}
    $B.has_session_storage = false
    try {
        if (sessionStorage) {
            $B.session_storage = sessionStorage
            $B.has_session_storage = true
        }
    } catch (err) {}
} else {
    $B.has_local_storage = false
    $B.has_session_storage = false
}

var _window = globalThis

_window.location ||= {
            href:'',
            origin: '',
            pathname: ''
        }

_window.navigator ||= {userLanguage: ''}

_window.document  ||= {
    getElementsByTagName: () => [{src: "http://localhost/"}],  // TODO: maybe needs some adaptations
    currentScript: {src: "http://localhost/"}, // TODO: maybe needs some adaptations
    querySelectorAll: () => []
}

_window.HTMLElement ||= class HTMLElement {}
_window.MutationObserver ||= function() { this.observe = () => {};  }
_window.customElements   ||= {define: () => {} }

var href = _window.location.href
$B.protocol = href.split(':')[0]

$B.indexedDB = _window.indexedDB

if ($B.brython_path === undefined) {
    // Get url of this script brython_builtins.js
    var this_url
    if ($B.isWebWorker) {
        this_url = _window.location.href
        if (this_url.startsWith("blob:")) {
            this_url = this_url.substr(5)
        }
    } else {
        this_url = document.currentScript.src
    }

    var elts = this_url.split('/')
    elts.pop()
    // brython_path is the url of the directory holding brython core scripts
    // It is used to import modules of the standard library
    $B.brython_path = elts.join('/') + '/'
} else {
    if (! $B.brython_path.endsWith("/")) {
        $B.brython_path += "/"
    }
}

var parts_re = new RegExp('(.*?)://(.*?)/(.*)'),
    mo = parts_re.exec($B.brython_path)
if (mo) {
    $B.full_url = {protocol: mo[1],
                   host: mo[2],
                   address: mo[3]}
    if (['http', 'https'].includes(mo[1])) {
        $B.domain = mo[1] + '://' + mo[2]
    }
}

// Get the URL of the directory where the script stands
var path = _window.location.origin + _window.location.pathname,
    path_elts = path.split("/")
path_elts.pop()
$B.script_dir = path_elts.join("/")

mo = parts_re.exec($B.script_dir)
if (mo) {
    if (['http', 'https'].includes(mo[1])) {
        $B.script_domain = mo[1] + '://' + mo[2]
    }
} else {
    var parts_re_root = new RegExp('(.*?)://(.*?)'),
        mo = parts_re_root.exec($B.script_dir)
    if (mo && ['http', 'https'].includes(mo[1])) {
        // script is at server root (issue #2412)
        $B.script_domain = $B.script_dir
    }
}

$B.strip_host = function(url) {
    try {
        var parsed_url = new URL(url)
        return parsed_url.pathname.substr(1) + parsed_url.search +
            parsed_url.hash
    }catch{
        console.log(Error().stack)
        throw Error("not a url: " + url)
    }
}

// URL of the script where function brython() is called
// Remove part after # (cf. issue #2035)
var href = $B.script_path = _window.location.href.split('#')[0],
    href_elts = href.split('/')
href_elts.pop()
if ($B.isWebWorker || $B.isNode) {
    href_elts.pop()
}
$B.curdir = href_elts.join('/')

// For all the scripts defined in the page as webworkers, mapping between
// script name and its source code
$B.webworkers = {}

// File cache, indexed by module paths
$B.file_cache = {}

// Mapping between script url and script name
$B.url2name = {}

// Mapping between script url and script object
$B.scripts = {}

// Mapping between script url and import-related information (path, metapath,
// path hooks)
$B.import_info = {}

// Maps the name of imported modules to the module object
$B.imported = {}

// Maps the name of modules to the matching Javascript code
$B.precompiled = {}

// Frame object, reset every time an execution frame is entered or exited
$B.frame_obj = null

var _b_ = $B.builtins = {}

$B.created_types = {}

$B.NULL = {null: null}

$B.get_mro = function(cls) {
    return cls.tp_mro ?? cls.__mro__
}

$B.make_mro = function(cls) {
    // method resolution order
    // copied from http://code.activestate.com/recipes/577748-calculate-the-mro-of-a-class/
    // by Steve d'Aprano
    if (cls === undefined) {
        $B.RAISE(_b_.TypeError,
            'unbound method type.mro() needs an argument')
    }
    var bases = cls.tp_bases,
        seqs = [],
        pos1 = 0
    for (var base of bases) {
        if (bases.indexOf(base) != bases.lastIndexOf(base)) {
            $B.RAISE(_b_.TypeError,
                `duplicate base class ${$B.get_name(base)}`)
        }
        // We can't simply push bases[i].__mro__
        // because it would be modified in the algorithm
        let bmro = [],
            pos = 0
        if(base === undefined ||
                $B.get_mro(base) === undefined){
            if (base === undefined) {
                console.log('no base', cls)
            }
            if (base[$B.OB_TYPE] === undefined) {
                // Brython class inherits a Javascript constructor. The
                // constructor is the attribute js_func
                return [_b_.object]
            } else {
                console.log('error for base', base)
                console.log('cls', cls)
            }
        }
        bmro[pos++] = base
        if (base.tp_mro === undefined) {
            console.log('no tp_mro for base', base)
        }
        var _tmp = base.tp_mro.slice()
        if (_tmp) {
            if (_tmp[0] === base) {
                _tmp.splice(0, 1)
            }
            for (var k = 0; k < _tmp.length; k++) {
                bmro[pos++] = _tmp[k]
            }
        }
        seqs[pos1++] = bmro
    }

    seqs[pos1++] = bases.slice()

    var mro = [cls],
        mpos = 1
    while (1) {
        let non_empty = [],
            pos = 0
        for (let i = 0; i < seqs.length; i++) {
            if (seqs[i].length > 0) {non_empty[pos++] = seqs[i]}
        }
        if (non_empty.length == 0) {
            break
        }
        let candidate
        for (let i = 0; i < non_empty.length; i++) {
            let seq = non_empty[i]
            candidate = seq[0]
            let not_head = [],
                pos = 0
            for (let j = 0; j < non_empty.length; j++) {
                let s = non_empty[j]
                if (s.slice(1).indexOf(candidate) > -1) {
                    not_head[pos++] = s
                }
            }
            if (not_head.length > 0) {
                candidate = null
            } else {
                break
            }
        }
        if (candidate === null) {
            var heads = new Set(non_empty.map(seq => seq[0]))
            $B.RAISE(_b_.TypeError, 'Cannot create a consistent method ' +
                'resolution order (MRO) for bases ' +
                Array.from(heads, $B.get_name).join(', '))
        }
        mro[mpos++] = candidate
        for (let i = 0; i < seqs.length;  i++) {
            let seq = seqs[i]
            if (seq[0] === candidate) { // remove candidate
                seqs[i].shift()
            }
        }
    }
    if (mro[mro.length - 1] !== _b_.object) {
        mro[mpos++] = _b_.object
    }
    if (mro[0] !== cls) {
        console.log('bizarre', cls, mro)
    }

    return mro
}

$B.is_type = function(obj) {
    var klass = $B.get_class(obj)
    return klass.tp_mro.includes(_b_.type)
}

$B.is_bytes = function(obj) {
    return obj?.[$B.OB_TYPE]?.tp_flags & $B.TPFLAGS.BYTES_SUBCLASS
}

$B.is_dict = function(obj) {
    return obj && obj[$B.OB_TYPE]?.tp_flags & $B.TPFLAGS.DICT_SUBCLASS
}

$B.is_int = function(obj) {
    return typeof obj == 'number' ||
           typeof obj == 'bigint' ||
           typeof obj == 'boolean' ||
           obj?.[$B.OB_TYPE]?.tp_flags & $B.TPFLAGS.LONG_SUBCLASS
}

$B.is_list = function(obj) {
    return obj?.[$B.OB_TYPE]?.tp_flags & $B.TPFLAGS.LIST_SUBCLASS
}

$B.is_str = function(obj) {
    return typeof obj == 'string' ||
        obj?.[$B.OB_TYPE]?.tp_flags & $B.TPFLAGS.UNICODE_SUBCLASS
}

$B.is_tuple = function(obj) {
    return obj?.[$B.OB_TYPE]?.tp_flags & $B.TPFLAGS.TUPLE_SUBCLASS
}

$B.is_builtin_type = function(cls) {
    return ! (cls.tp_flags & $B.TPFLAGS.HEAPTYPE)
}

$B.is_big_int = function(obj) {
    return obj != null && typeof $B.int_value(obj) === 'bigint'
}

$B.is_sequence = function(obj) {
    var type = $B.get_class(obj)
    var flags = $B.search_slot(type, 'tp_flags', $B.NULL)
    if (flags !== $B.NULL) {
        return flags & $B.TPFLAGS.SEQUENCE
    }
    return false
}

$B._PyType_HasFeature = function(type, feature) {
    return type.tp_flags & feature != 0
}

$B.make_builtin_class = function(tp_name, tp_bases) {
    if (tp_name === undefined) {
        console.log('no tp name')
        console.log(Error().stack)
    }
    var cls = {
        [$B.OB_TYPE]: _b_.type,
        ht_qualname: tp_name,
        tp_name,
        tp_bases: tp_bases ?? [_b_.object],
        tp_base: tp_bases ? tp_bases[0] : _b_.object,
        tp_flags: tp_bases ? tp_bases[0].tp_flags : $B.TPFLAGS.BASETYPE,
        tp_subclasses: []
    }
    if (tp_bases) {
        cls.tp_mro = [cls, ...tp_bases, _b_.object]
    } else {
        cls.tp_mro = [cls, _b_.object]
    }
    $B.created_types[tp_name] = cls
    return cls
}

// same, but used in Javascript modules, not in core scripts
$B.make_type = function(tp_name, tp_bases) {
    if (tp_name === undefined) {
        console.log('no tp name')
        console.log(Error().stack)
    }
    var cls = {
        [$B.OB_TYPE]: _b_.type,
        tp_name,
        tp_bases: tp_bases ?? [_b_.object],
        tp_base: tp_bases ? tp_bases[0] : _b_.object
    }
    $B.init_dict(cls)
    if (tp_bases) {
        cls.tp_mro = [cls, ...tp_bases, _b_.object]
    } else {
        cls.tp_mro = [cls, _b_.object]
    }
    return cls
}

$B.obj_dict = function(obj, exclude) {
    return obj
}

// Set attributes of klass methods
$B.set_func_names = function(klass, module) {
    for (var attr in klass) {
        if (typeof klass[attr] == 'function') {
            $B.add_function_infos(klass, attr, module)
        }
    }
    if ($B.get_dict && $B.get_dict(klass)) {
        $B.set_to_dict(klass, '__module__', module)
    }
    // Also seed $function_infos on tp_funcs entries. Brython-native classes
    // expose their methods through `tp_funcs` (the C-style slot table); when
    // those methods are returned as bound methods, `method.tp_repr` reads
    // `self.im_func.$function_infos[__qualname__]`. Without this loop, the
    // tp_funcs functions had no $function_infos, so `repr(instance.method)`
    // or any assertRaises-style report on a bound method would crash with
    // `self.$function_infos is undefined`.
    if (klass.tp_funcs) {
        for (var attr in klass.tp_funcs) {
            if (typeof klass.tp_funcs[attr] == 'function') {
                $B.add_function_infos(klass.tp_funcs, attr, module,
                    (klass.tp_name || '') + '.' + attr)
            }
        }
    }
}

$B.add_function_infos = function(klass, attr, module, qualname) {
    module = module ?? klass.__module__
    qualname = qualname ?? module + '.' + attr
    $B.set_function_infos(klass[attr],
        {
            __doc__: klass[attr].__doc__ || '',
            __module__: module,
            __name__: attr,
            __qualname__ : qualname,
            __defaults__: [],
            __kwdefaults__: {}
       }
    )
}

// Set function attributes
$B.set_function_infos = function(f, attrs) {
    f.$function_infos = f.$function_infos ?? []
    for (var key in attrs) {
        if ($B.func_attrs[key] === undefined) {
            throw Error('no function attribute ' + key)
        }
        f.$function_infos[$B.func_attrs[key]] = attrs[key]
    }
}

$B.set_function_attr = function(func, attr, value) {
    if ($B.func_attrs[attr] === undefined) {
        throw Error('no function attribute ' + attr)
    }
    func.$function_infos[$B.func_attrs[attr]] = value
}

$B.builtins_scope = {
    id:'__builtins__',
    module:'__builtins__',
    binding: {}
}

// system language ( _not_ the one set in browser settings)
// cf http://stackoverflow.com/questions/1043339/javascript-for-detecting-browser-language-preference
$B.language = _window.navigator.userLanguage || _window.navigator.language

$B.locale = "C" // can be reset by locale.setlocale

// Set attribute "tz_name", used in module time to return the
// attribute tm_zone of struct_time instances
var date = new Date()
var formatter = new Intl.DateTimeFormat($B.language, {timeZoneName: 'short'}),
    short = formatter.format(date)
formatter = new Intl.DateTimeFormat($B.language, {timeZoneName: 'long'})
var long = formatter.format(date)
var ix = 0,
    minlen = Math.min(short.length, long.length)
while (ix < minlen && short[ix] == long[ix]) {
    ix++
}
$B.tz_name = long.substr(ix).trim()

// flags for methods
$B.METH_VARARGS = 0x0001
$B.METH_KEYWORDS = 0x0002
$B.METH_NOARGS = 0x0004
$B.METH_O = 0x0008
$B.METH_CLASS = 0x0010
$B.METH_STATIC = 0x0020
$B.METH_COEXIST = 0x0040
$B.METH_FASTCALL = 0x0080
$B.METH_METHOD = 0x0200

// type flags, copied from CPython Include/object.h
$B.TPFLAGS = {
    STATIC_BUILTIN: 1 << 1,
    INLINE_VALUES: 1 << 2,
    MANAGED_WEAKREF: 1 << 3,
    MANAGED_DICT: 1 << 4,
    SEQUENCE: 1 << 5,
    MAPPING: 1 << 6,
    DISALLOW_INSTANTIATION: 1 << 7,
    IMMUTABLETYPE: 1 << 8,
    HEAPTYPE: 1 << 9,
    BASETYPE: 1 << 10,
    HAVE_VECTORCALL: 1 << 11,
    READY: 1 << 12,
    READYING: 1 << 13,
    HAVE_GC: 1 << 14,
    METHOD_DESCRIPTOR: 1 << 17,
    IS_ABSTRACT:1 << 20,
    MATCH_SELF: 1 << 22,
    ITEMS_AT_END: 1 << 23,
    LONG_SUBCLASS: 1 << 24,
    LIST_SUBCLASS: 1 << 25,
    TUPLE_SUBCLASS: 1 << 26,
    BYTES_SUBCLASS: 1 << 27,
    UNICODE_SUBCLASS: 1 << 28,
    DICT_SUBCLASS: 1 << 29,
    BASE_EXC_SUBCLASS: 1 << 30,
    TYPE_SUBCLASS: 1 << 31,
    HAVE_FINALIZE: 1 << 0,
    HAVE_VERSION_TAG: 1 << 18
}
$B.TPFLAGS.PREHEADER = $B.TPFLAGS.MANAGED_WEAKREF | $B.TPFLAGS.MANAGED_DICT

// compiler flags, used in libs/_ast.js and compile()
$B.PyCF_ONLY_AST = 1024
$B.PyCF_TYPE_COMMENTS = 0x1000
$B.CO_FUTURE_ANNOTATIONS = 0x1000000
$B.PyCF_ALLOW_INCOMPLETE_INPUT = 0x4000

$B.COMPILER_FLAGS = {
    OPTIMIZED: 1,
    NEWLOCALS: 2,
    VARARGS: 4,
    VARKEYWORDS: 8,
    NESTED: 16,
    GENERATOR: 32,
    NOFREE: 64,
    COROUTINE: 128,
    ITERABLE_COROUTINE: 256,
    ASYNC_GENERATOR: 512
}

var DEF_GLOBAL = 1,           /* global stmt */
    DEF_LOCAL = 2 ,           /* assignment in code block */
    DEF_PARAM = 2 << 1,         /* formal parameter */
    DEF_NONLOCAL = 2 << 2,      /* nonlocal stmt */
    USE = 2 << 3 ,              /* name is used */
    DEF_FREE = 2 << 4 ,         /* name used but not defined in nested block */
    DEF_FREE_CLASS = 2 << 5,    /* free variable from class's method */
    DEF_IMPORT = 2 << 6,        /* assignment occurred via import */
    DEF_ANNOT = 2 << 7,         /* this name is annotated */
    DEF_COMP_ITER = 2 << 8,     /* this name is a comprehension iteration variable */
    DEF_TYPE_PARAM = 2 << 9,    /* this name is a type parameter */
    DEF_COMP_CELL = 2 << 10       /* this name is a cell in an inlined comprehension */

var DEF_BOUND = DEF_LOCAL | DEF_PARAM | DEF_IMPORT

/* GLOBAL_EXPLICIT and GLOBAL_IMPLICIT are used internally by the symbol
   table.  GLOBAL is returned from PyST_GetScope() for either of them.
   It is stored in ste_symbols at bits 12-15.
*/
var SCOPE_OFFSET = 12,
    SCOPE_OFF = SCOPE_OFFSET,
    SCOPE_MASK = (DEF_GLOBAL | DEF_LOCAL | DEF_PARAM | DEF_NONLOCAL)

var LOCAL = 1,
    GLOBAL_EXPLICIT = 2,
    GLOBAL_IMPLICIT = 3,
    FREE = 4,
    CELL = 5

var TYPE_CLASS = 1,
    TYPE_FUNCTION = 0,
    TYPE_MODULE = 2

$B.SYMBOL_FLAGS = {
    DEF_GLOBAL,       /* global stmt */
    DEF_LOCAL,        /* assignment in code block */
    DEF_PARAM,        /* formal parameter */
    DEF_NONLOCAL,     /* nonlocal stmt */
    USE,              /* name is used */
    DEF_FREE,         /* name used but not defined in nested block */
    DEF_FREE_CLASS,   /* free variable from class's method */
    DEF_IMPORT,       /* assignment occurred via import */
    DEF_ANNOT,        /* this name is annotated */
    DEF_COMP_ITER,    /* this name is a comprehension iteration variable */
    DEF_TYPE_PARAM,   /* this name is a type parameter */
    DEF_COMP_CELL,    /* this name is a cell in an inlined comprehension */

    DEF_BOUND,

    SCOPE_OFFSET,
    SCOPE_OFF,
    SCOPE_MASK,

    LOCAL,
    GLOBAL_EXPLICIT,
    GLOBAL_IMPLICIT,
    FREE,
    CELL,

    TYPE_CLASS,
    TYPE_FUNCTION,
    TYPE_MODULE
}

/* Types allowed for setting member values */
$B.TYPES = {
    SHORT: 0,
    INT: 1,
    LONG: 2,
    FLOAT: 3,
    DOUBLE: 4,
    STRING: 5,
    OBJECT: 6,
    CHAR: 7,
    BYTE: 8,
    UBYTE: 9,
    USHORT: 10,
    UINT: 11,
    ULONG: 12,
    STRING_INPLACE: 13,
    BOOL: 14,
    OBJECT_EX: 16,
    LONGLONG: 17,
    ULONGLONG: 18,
    PYSSIZET: 19,
    NONE: 20
}

$B.Py_READONLY = 1

// minimum and maximum safe integers
$B.max_int = Math.pow(2, 53) - 1
$B.min_int = -$B.max_int

$B.int_max_str_digits = 4300
$B.str_digits_check_threshold = 640

// maximum array size (Javascript constraint)
$B.max_array_size = 2 ** 32 - 1

// maxsize
$B.maxsize = 2n ** 63n - 1n

$B.recursion_limit = 900

// Mapping between operators and special Python method names
$B.op2method = {
    operations: {
        "**": "pow", "//": "floordiv", "<<": "lshift", ">>": "rshift",
        "+": "add", "-": "sub", "*": "mul", "/": "truediv", "%": "mod",
        "@": "matmul" // PEP 465
    },
    augmented_assigns: {
        "//=": "ifloordiv", ">>=": "irshift", "<<=": "ilshift", "**=": "ipow",
        "+=": "iadd","-=": "isub", "*=": "imul", "/=": "itruediv",
        "%=": "imod", "&=": "iand","|=": "ior","^=": "ixor", "@=": "imatmul"
    },
    binary: {
        "&": "and", "|": "or", "~": "invert", "^": "xor"
    },
    comparisons: {
        "<": "lt", ">": "gt", "<=": "le", ">=": "ge", "==": "eq", "!=": "ne"
    },
    boolean: {
        "or": "or", "and": "and", "in": "in", "not": "not", "is": "is"
    },
    subset: function() {
        var res = {},
            keys = []
        if (arguments[0] == "all") {
            keys = Object.keys($B.op2method)
            keys.splice(keys.indexOf("subset"), 1)
        } else {
            for (var arg of arguments) {
                keys.push(arg)
            }
        }
        for (var key of keys) {
            var ops = $B.op2method[key]
            if (ops === undefined) {
                throw Error(key)
            }
            for (var attr in ops) {
                res[attr] = ops[attr]
            }
        }
        return res
    }
}

$B.method_to_op = {}
for (var category in $B.op2method) {
    if (category == 'boolean') {
        // "and" and "or" are not the operators of __and__ and __or__
        continue
    }
    for (var op in $B.op2method[category]) {
        var method = `__${$B.op2method[category][op]}__`
        $B.method_to_op[method] = op
    }
}

$B.method_to_op.__divmod__ = 'divmod()'

// Symbols
$B.OB_TYPE = Symbol('OB_TYPE') // object type
$B.ID = Symbol('ID') // used for built-in id()
$B.FAST_ITER = Symbol('FAST_ITER') // fast iteration
$B.KW = Symbol('KW') // keyword arguments of a call: {[$B.KW]: [named, ...unpacked]}


// special repr() for some codepoints, used in py_string.js and py_bytes.js
$B.special_string_repr = {
    8: "\\x08",
    9: "\\t",
    10: "\\n",
    11: "\\x0b",
    12: "\\x0c",
    13: "\\r",
    92: "\\\\",
    160: "\\xa0"
}

// Used to compute the hash value of some objects (see
// py_builtin_functions.js)
$B.$py_next_hash = Math.pow(2, 53) - 1

// $py_UUID guarantees a unique id.  Do not use this variable
// directly, use the $B.UUID function defined in py_utils.js
$B.$py_UUID = Math.floor(Math.random() * 2 ** 50)

// Magic name used in lambdas
$B.lambda_magic = Math.random().toString(36).substr(2, 8)

// Function attributes
const func_attrs = ['__module__', '__name__', '__qualname__', '__file__',
    '__defaults__', '__kwdefaults__', '__doc__', 'arg_names',
    'args_vararg', 'args_kwarg', 'positional_length', 'lineno', 'flags',
    'free_vars', 'kwonlyargs_length', 'posonlyargs_length', 'varnames',
    '__annotations__', '__type_params__', '__globals__', 'method_class'
    ]

// Rank of function attributes in .$function_infos
var i = 0
$B.func_attrs = {}
for (var func_attr of func_attrs) {
    $B.func_attrs[func_attr] = i++
}

$B.globals = function() {
    // Can be used in Javascript console to inspect global namespace
    return $B.frame_obj.frame[3]
}

$B.$options = {}

$B.builtins_repr_check = function(builtin, args) {
    // Called when entering method __repr__ of builtin classes, to check the
    // the number of arguments, and that the only argument is an instance of
    // the builtin class
    var $ = $B.args('__repr__', 1, {self: null}, args)
    var self = $.self
    if (! $B.$isinstance(self, builtin)) {
        var _b_ = $B.builtins
        $B.RAISE(_b_.TypeError, "descriptor '__repr__' requires a " +
            `'${builtin.tp_name}' object but received a ` +
            `'${$B.class_name(self)}'`)
    }
}

// Update the Virtual File System
$B.update_VFS = function(scripts) {
    $B.VFS = $B.VFS || {}
    var vfs_timestamp = scripts.$timestamp
    if (vfs_timestamp !== undefined) {
        delete scripts.$timestamp
    }
    for (var script in scripts) {
        if ($B.VFS.hasOwnProperty(script)) {
            console.warn("Virtual File System: duplicate entry " + script)
        }
        $B.VFS[script] = scripts[script]
        $B.VFS[script].timestamp = vfs_timestamp
    }
    $B.stdlib_module_names = Object.keys($B.VFS)
}

$B.loadBrythonPackage = function(brythonPackage) {
    $B.use_VFS = true
    $B.update_VFS(brythonPackage)
}

$B.add_files = function(files) {
    // Used to add files that programs can open with open()
    $B.files = $B.files || {}
    for (var file in files) {
        $B.files[file] = files[file]
    }
}

$B.has_file = function(file) {
    // Used to check if a file was added to $B.files
    return ($B.files && $B.files.hasOwnProperty(file))
}

$B.show_tokens = function(src, mode) {
    // show the tokens generated by python_tokenizer.js for source code src
    for (var token of $B.tokenizer(src, '<string>', mode || 'file')) {
        console.log(token.type, $B.builtins.repr(token.string),
        `[${token.lineno}.${token.col_offset}-` +
        `${token.end_lineno}.${token.end_col_offset}]`,
        token.line)
    }
}

function from_py(src, script_id) {
    if (! $B.options_parsed) {
        // parse options so that imports succeed
        $B.parse_options()
    }

    // fake names
    script_id = script_id  || 'python_script_' + $B.UUID()
    var filename = $B.script_path + '#' + script_id
    $B.url2name[filename] = script_id
    $B.imported[script_id] = $B.module.$factory(script_id)

    var root = __BRYTHON__.py2js({src, filename},
                                 script_id, script_id,
                                 __BRYTHON__.builtins_scope)
    return root.to_js()
}

$B.pythonToAST = function(python_code, filename, mode) {
    let parser = new $B.Parser(python_code, filename ?? 'test', mode ?? 'file')
    return $B._PyPegen.run_parser(parser)
}

$B.python_to_js = function(src, script_id) {
    /*

    Meant to be used in a Javascript program to execute Python code

    Returns JS source code that, when executed, returns the globals object for
    the Python program

    Example:

        var ns = eval(__BRYTHON__.python_to_js("x = 1 + 2"))
        console.log(ns.x) // 3

    */

    return "(function() {\n" + from_py(src, script_id) + "\nreturn locals}())"
}

$B.pythonToJS = $B.python_to_js

var fakeScript = $B.fakeScript = function(filename) {
    this.options = {}
}

fakeScript.prototype.getAttribute = function(key) {
    return this.options[key] ?? null
}

fakeScript.prototype.dispatchEvent = function() {
    // ignore
}

$B.runPythonSource = function(src, options) {
    var script_id

    if (options) {
        if (typeof options == 'string') {
            script_id = options
        } else if (options.constructor === Object) {
            if (options.hasOwnProperty('id')) {
                script_id = options.id
                delete options.id
            }
        } else {
            console.debug('invalid options argument:', options)
        }
    }
    // Simulate an HTML <script> tag so we can use $B.run_script()
    var script = new fakeScript(),
        url = $B.script_path = globalThis.location.href.split('#')[0]
    // Set options to the fake <script> tag
    if (options) {
        for (var [key, value] of Object.entries(options)) {
            script.options[key] = value
        }
    }
    script_id = script_id ?? 'python_script_' + $B.UUID()
    $B.run_script(script, src, script_id, url, true)
    return $B.imported[script_id]
}

// return a reference to an already imported module
$B.getPythonModule = function(name) {
    return $B.imported[name]
}

$B.importPythonModule = function(name, options) {
    return $B.runPythonSource('import ' + name, options)
}

// return the module with specified name
$B.importModule = function(name, options) {
    if (! $B.imported.hasOwnProperty(name)) {
        $B.runPythonSource('import ' + name, options)
    }
    return $B.imported[name]
}

})(__BRYTHON__);
