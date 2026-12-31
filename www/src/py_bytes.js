"use strict";

(function($B) {

var _b_ = $B.builtins

var from_unicode = {},
    to_unicode = {}

function bytes_value(obj) {
    return $B.get_class(obj) === bytes ? obj : fast_bytes(obj.source)
}

// Conversion of byte-like objects (bytes, bytearray, memoryview, array.array...)
// into a list of bytes
// Make the function an attribute of $B, it is used in libs/_binascii.js
$B.to_bytes = function(obj) {
    var res
    if ($B.$isinstance(obj, [bytes, bytearray])) {
        res = obj.source
    } else {
        var ga = $B.$getattr(obj, "tobytes", null)
        if (ga !== null) {
            res = $B.$call(ga).source
        } else {
            $B.RAISE(_b_.TypeError, "object doesn't support the buffer protocol")
        }
    }
    return res
}

var ws_cars = []
var ws = '\r\n \t'
for (let i = 0, len = ws.length; i < len; i++) {
    ws_cars.push(ws.charCodeAt(i))
}

function invalid(other) {
    return ! $B.$isinstance(other, [bytes, bytearray])
}

var is_bytes_like = $B.is_bytes_like = function(obj) {
    return $B.$getattr($B.get_class(obj), '__buffer__', $B.NULL) !== $B.NULL
}

function get_list_from_bytes_like(obj) {
    var buf = $B.$call($B.$getattr(obj, '__buffer__'), 0)
    if (! $B.exact_type(buf, _b_.memoryview)) {
        $B.RAISE(_b_.TypeError,
            `__buffer__ should return memoryview, not ${$B.class_name(buf)}`
        )
    }
    return _b_.memoryview.tp_funcs.tolist(buf)
}

function check_buffer(arg) {
    if (! is_bytes_like(arg)) {
        $B.RAISE(_b_.TypeError, "a bytes-like object is required, " +
                "not '" + $B.class_name(arg) + "'")
    }
}

function check_buffer_or_int(arg) {
    if (! $B.is_int(arg) && ! is_bytes_like(arg)) {
        $B.RAISE(_b_.TypeError,
            `argument should be integer or bytes-like object, ` +
            `not '${$B.class_name(sub)}'`
        )
    }
}

/* bytearray_iterator start */
$B.bytearray_iterator.tp_iter = function(self) {
    return self
}

$B.bytearray_iterator.tp_iternext = function*(self){
    self.index++
    if (self.index >= self.obj.source.length) {
        // exhausted for good, whatever the bytearray grows to
        self.index = Infinity
        return
    }
    yield self.obj.source[self.index]
}

var bytearray_iterator_funcs = $B.bytearray_iterator.tp_funcs = {}

bytearray_iterator_funcs.__length_hint__ = function(self) {
    return Math.max(0, self.obj.source.length - self.index - 1)
}

bytearray_iterator_funcs.__reduce__ = function(self) {
    return $B.fast_tuple([_b_.iter, $B.fast_tuple([self.obj]), 0])
}

bytearray_iterator_funcs.__setstate__ = function(self, value) {
    // -1 is a position as well: the end
    var index = $B.clip_index(value, -1, self.obj.source.length)
    if (self.index !== Infinity) {
        self.index = index < 0 ? Infinity : index - 1
    }
    return _b_.None
}

$B.bytearray_iterator.tp_methods = ["__length_hint__", "__reduce__", "__setstate__"]

/* bytearray_iterator end */

//bytearray() (built in class)
var bytearray = _b_.bytearray

function no_resizing() {
    $B.RAISE(_b_.BufferError,
        "Existing exports of data: object cannot be re-sized")
}

function self_arg(func_name, args) {
    var $ = $B.args(func_name, 1, {self: null}, args, null, null, null)
    return $.self
}

function self_other_args(func_name, args) {
    var $ = $B.args(func_name, 2, {self: null, other: null}, args, null,
                null, null)
    return [$.self, $.other]
}

function main_type(obj) {
    // used in methods to get the result type
    // the type of obj.upper() is bytearray if obj type is a subclass of
    // bytearray
    return $B.$isinstance(obj, _b_.bytearray) ? _b_.bytearray : _b_.bytes
}

function tp(obj) {
    return main_type(obj).tp_name + '.'
}

function dict_or_not(cls, instance) {
    if ($B.instance_has_dict(cls)) {
        $B.init_dict(instance)
    }
    return instance
}

function _new(cls, args, kw) {
    let [source, encoding, errors] = $B.unpack_args($B.get_name(cls), args,
        ['source', 'encoding', 'errors'],
        {source: $B.NULL, encoding: $B.NULL, errors: $B.NULL}
    )
    if (source === $B.NULL) {
        let instance = {
            [$B.OB_TYPE]: cls,
            source: []
        }
        return dict_or_not(cls, instance)
    }

    var kw_encoding = $B.str_dict_get(kw, 'encoding', $B.NULL)
    if (encoding !== $B.NULL) {
        if (kw_encoding !== $B.NULL) {
            $B.RAISE(_b_.TypeError,
                `argument for bytes() given by name ('encoding') ` +
                `and position (2)`
            )
        }
    } else {
        encoding = kw_encoding
    }
    var kw_errors = $B.str_dict_get(kw, 'errors', $B.NULL)
    if (errors !== $B.NULL) {
        if (kw_errors !== $B.NULL) {
            $B.RAISE(_b_.TypeError,
                `argument for bytes() given by name ('errors') ` +
                `and position (3)`
            )
        }
    } else {
        errors = kw_errors === $B.NULL ? 'strict' : kw_errors
    }

    if (typeof source == "string" || $B.is_str(source)) {
        if (encoding === $B.NULL) {
             $B.RAISE(_b_.TypeError, 'string argument without an encoding')
        }
        let res = encode(source, encoding, errors)
        if (! $B.$isinstance(res, bytes)) {
            $B.RAISE(_b_.TypeError, `'${encoding}' codec returns ` +
                `${$B.class_name(res)}, not bytes`)
        }
        // encode returns bytes
        res[$B.OB_TYPE] = cls
        return dict_or_not(cls, res)
    }
    if (encoding !== $B.NULL) {
        $B.RAISE(_b_.TypeError, "encoding without a string argument")
    }
    if (typeof source == "number" || $B.is_int(source)) {
        var size = $B.PyNumber_Index(source)
        if (size < 0) {
            $B.RAISE(_b_.ValueError, "negative count")
        }
        source = []
        for (var i = 0; i < size; i++) {
            source[i] = 0
        }
    } else if ($B.$isinstance(source, [_b_.bytes, _b_.bytearray])) {
        source = source.source
    } else if ($B.$isinstance(source, _b_.memoryview)) {
        source = source.obj.source
    }else if($B.imported.array &&
            $B.$isinstance(source, $B.module_getattr($B.imported.array, 'array'))){
        var array = $B.module_getattr($B.imported.array, 'array')
        source = array.tp_funcs.tobytes(source).source
    } else {
        var int_list,
            klass = $B.get_class(source)
        if (klass === _b_.list || klass === _b_.tuple) {
            int_list = source
        } else if ($B.$getattr(source, '__bytes__', $B.NULL) === $B.NULL &&
                is_bytes_like(source)) {
            int_list = get_list_from_bytes_like(source)
        } else {
            try {
                int_list = _b_.list.$factory(source)
            } catch (err) {
                var bytes_method = $B.$getattr(source, '__bytes__', _b_.None)
                if (bytes_method === _b_.None) {
                    $B.RAISE(_b_.TypeError, "cannot convert " +
                        `'${$B.class_name(source)}' object to bytes`)
                }
                let res = $B.$call(bytes_method)
                if (! $B.is_bytes(res)) {
                    $B.RAISE(_b_.TypeError, `__bytes__ returned ` +
                        `non-bytes (type ${$B.class_name(res)})`)
                }
                return dict_or_not(cls, res)
            }
        }
        source = []
        for (var item of int_list) {
            item = $B.PyNumber_Index(item)
            if (item >= 0 && item < 256) {
                source.push(item)
            } else {
                $B.RAISE(_b_.ValueError,
                    "bytes must be in range (0, 256)")
            }
        }
    }
    let instance = {
        [$B.OB_TYPE]: cls,
        source
    }
    return dict_or_not(cls, instance)
}

function bytearray_delitem(self, arg) {
    if (self.exports) {
        if ($B.$isinstance(arg, _b_.slice)) {
            var slice = _b_.slice.$conv_for_seq(arg, self.source.length)
            if (slice.stop - slice.start > 0) {
                no_resizing()
            }
        } else {
            no_resizing()
        }
    }
    return $B.list_delitem(self.source, arg)
}

function capitalize(self) {
    $B.meth_noargs(tp(self)+'capitalize', arguments)
    var src = self.source,
        len = src.length,
        buffer = src.slice()

    if (buffer[0] > 96 && buffer[0] < 123) {buffer[0] -= 32}

    for (var i = 1; i < len; ++i) {
        if (buffer[i] > 64 && buffer[i] < 91) {
            buffer[i] += 32
        }
    }
    return main_type(self).$factory(buffer)
}

function center() {
    var $ = $B.args('center', 3, {self: null, width: null, fillbyte: null},
                arguments, {fillbyte: bytes.$factory([32])}, null, null)

    var diff = $.width - $.self.source.length
    if (diff <= 0) {
        return bytes.$factory($.self.source)
    }
    var type = main_type(self)
    var ljust = type.tp_funcs.ljust($.self, $.self.source.length + Math.floor(diff / 2),
        $.fillbyte)
    return type.tp_funcs.rjust(ljust, $.width, $.fillbyte)
}

function search_bounds(self, start, end) {
    // The bounds of a search in self: indices counted from the end when
    // negative, the end clipped to the bytes. There is no region to search
    // when start > end.
    var len = self.source.length
    var bounds = [start, end].map(function(bound, rank) {
        if (bound === _b_.None) {
            return rank == 0 ? 0 : len
        }
        if ($B.search_in_mro($B.get_class(bound), '__index__', $B.NULL) === $B.NULL) {
            $B.RAISE(_b_.TypeError, "slice indices must be integers " +
                "or None or have an __index__ method")
        }
        bound = Number($B.PyNumber_Index(bound))
        return bound < 0 ? Math.max(0, bound + len) : bound
    })
    return [bounds[0], Math.min(bounds[1], len)]
}

function matches(self, seq, pos) {
    for (var j = 0; j < seq.length; j++) {
        if (self.source[pos + j] != seq[j]) {
            return false
        }
    }
    return true
}

function count(self) {
    var $ = $B.args('count', 4,
                {self: null, sub: null, start: null, end: null},
                arguments, {start: _b_.None, end: _b_.None}, null, null)
    var self = $.self,
        sub = $.sub,
        [start, end] = search_bounds(self, $.start, $.end)

    var nb = 0

    if (typeof sub == "number") {
        if (sub < 0 || sub > 255) {
            $B.RAISE(_b_.ValueError, "byte must be in range(0, 256)")
        }
        for (var i = start; i < end; i++) {
            if (self.source[i] == sub) {
                nb++
            }
        }
        return nb
    }
    check_buffer(sub)
    var seq = get_list_from_bytes_like(sub)
    if (start > end) {
        return 0
    }
    if (seq.length == 0) {
        return end - start + 1
    }
    for (var i = start; i <= end - seq.length; i++) {
        if (matches(self, seq, i)) {
            nb++
            i += seq.length - 1
        }
    }
    return nb
}

function endswith() {
    var $ = $B.args('endswith', 4,
                {self: null, suffix: null, start: null, end: null},
                arguments, {start: _b_.None, end: _b_.None}, null, null)
    var self = $.self,
        suffix = $.suffix,
        [start, end] = search_bounds(self, $.start, $.end)
    if (is_bytes_like(suffix)) {
        var seq = get_list_from_bytes_like(suffix)
        return end - start >= seq.length &&
            matches(self, seq, end - seq.length)
    } else if ($B.is_tuple(suffix)) {
        for (let sub of suffix) {
            if (endswith(self, sub, start, end)) {
                return true
            }
        }
        return false
    } else {
        $B.RAISE(_b_.TypeError, "endswith first arg must be bytes-like " +
            "or a tuple of bytes-like, not " + $B.class_name($.suffix))
    }
}

function expandtabs() {
    var $ = $B.args('expandtabs', 2, {self: null, tabsize: null},
                arguments, {tabsize: 8}, null, null)
    var self = $.self,
        tabsize = $.tabsize
    var tab_spaces = []
    for (let i = 0; i < tabsize; ++i) {
        tab_spaces.push(32)
    }

    var buffer = self.source.slice()
    for (let i = 0; i < buffer.length; ++i) {
        if (buffer[i] === 9) {
            var nb_spaces = tabsize - i % tabsize
            var tabs = new Array(nb_spaces)
            tabs.fill(32)
            buffer.splice.apply(buffer, [i, 1].concat(tabs))
        }
    }
    return main_type(self).$factory(buffer)
}

function find() {
    var func = this // 'find' or 'rfind'
    var $ = $B.args(func, 4, {self: null, sub: null, start: null, end: null},
                arguments,
                {start: _b_.None, end: _b_.None}, null, null)
    var self = $.self,
        sub = $.sub,
        [start, end] = search_bounds(self, $.start, $.end)
    check_buffer_or_int(sub)
    var seq
    if ($B.is_int(sub)) {
        seq = [$B.PyNumber_Index(sub)]
    } else {
        seq = get_list_from_bytes_like(sub)
    }
    if (func == 'find') {
        for (var i = start; i <= end - seq.length; i++) {
            if (matches(self, seq, i)) {
                return i
            }
        }
    } else { // rfind
        for (var i = end - seq.length; i >= start; i--) {
            if (matches(self, seq, i)) {
                return i
            }
        }
    }
    return -1
}

function fromhex() {
    var $ = $B.args('fromhex', 2, {cls: null, string: null},
                arguments, null, null, null)
    var cls = $.cls,
        string = $.string
    string = string.replace(/\s/g, '')
    var source = []
    for (var i = 0; i < string.length; i += 2) {
        if (i + 2 > string.length) {
            $B.RAISE(_b_.ValueError, "non-hexadecimal number found " +
                "in fromhex() arg")
        }
        source.push(_b_.int.$factory(string.substr(i, 2), 16))
    }
    return $B.$call(cls, source)
}

function hex() {
    // Return a string which is hex representation of the instance
    // The hexstring can include a separator every specified number of bytes
    var $ = $B.args('hex', 3, {self:null, sep:null, bytes_per_sep:null},
                arguments, {sep: "", bytes_per_sep: 1}, null, null)
    var self = $.self,
        sep = $.sep,
        bytes_per_sep = $.bytes_per_sep,
        res = "",
        digits = "0123456789abcdef",
        bps = bytes_per_sep,
        jstart = bps,
        len = self.source.length
    if (bytes_per_sep < 0) {
        bps = -bytes_per_sep
        jstart = bps
    } else if (bytes_per_sep == 0) {
        sep = ''
    } else {
        jstart = len % bps
        if (jstart == 0) {
           jstart = bps
       }
    }
    for (var i = 0, j = jstart; i < len; i++) {
        var c = self.source[i]
        if (j == 0) {
            res += sep
            j = bps
        }
        j--
        res += digits[c >> 4]
        res += digits[c & 0x0f]
    }
    return res
}

function isalnum(self) {
    $B.meth_noargs(tp(self) + 'isalnum', arguments)
    var src = self.source,
        len = src.length,
        res = len > 0

    for (var i = 0; i < len && res; ++i) {
        res = (src[i] > 96 && src[i] < 123) || // Lowercase
              (src[i] > 64 && src[i] < 91) ||  // Uppercase
              (src[i] > 47 && src[i] < 58)     // Digit
    }
    return res
}

function isalpha(self) {
    $B.meth_noargs(tp(self) + 'isalpha', arguments)
    var src = self.source,
        len = src.length,
        res = len > 0

    for (var i = 0; i < len && res; ++i) {
        res = (src[i] > 96 && src[i] < 123) || (src[i] > 64 && src[i] < 91)
    }
    return res
}

function isascii(self) {
    $B.meth_noargs(tp(self) + 'isascii', arguments)
    for (var byte of self.source) {
        if (byte > 0x7F) {
            return false
        }
    }
    return true
}

function isdigit(self) {
    $B.meth_noargs(tp(self) + 'isdigit', arguments)
    var src = self.source,
        len = src.length,
        res = len > 0

    for (let i = 0; i < len && res; ++i) {
        res = src[i] > 47 && src[i] < 58
    }
    return res
}

function islower(self) {
    $B.meth_noargs(tp(self) + 'islower', arguments)
    var src = self.source,
        len = src.length,
        res = false

    for (let i = 0; i < len; ++i) {
        // Check for at least 1 lowercase ascii character
        res = res || (src[i] > 96 && src[i] < 123)

        // Don't allow any uppercase ascii characters
        if (src[i] > 64 && src[i] < 91) {return false}
    }

    return res
}

function isspace(self) {
    $B.meth_noargs(tp(self) + 'isspace', arguments)

    var src = self.source,
        len = src.length

    for (let i = 0; i < len; ++i) {
        switch (src[i]) {
            case 9:  // Horizontal tab
            case 10: // Line feed
            case 11: // Vertical tab
            case 12: // Form feed
            case 13: // Carriage return
            case 32: // Space
                break

            default:
                return false
        }
    }

    return true
}

function istitle(self) {
    $B.meth_noargs(tp(self) + 'istitle', arguments)
    var src = self.source,
        len = src.length,
        current_char_is_letter = false,
        prev_char_was_letter = false,
        is_uppercase = false,
        is_lowercase = false

    for (var i = 0; i < len; ++i) {
        is_lowercase = src[i] > 96 && src[i] < 123
        is_uppercase = src[i] > 64 && src[i] < 91
        current_char_is_letter = is_lowercase || is_uppercase

        if(current_char_is_letter &&
                (prev_char_was_letter && is_uppercase) ||
                (! prev_char_was_letter && is_lowercase)){
            return false
        }
        prev_char_was_letter = current_char_is_letter
    }

    return true
}

function isupper(self) {
    $B.meth_noargs(tp(self) + 'isupper', arguments)
    var src = self.source,
        len = src.length,
        res = false

    for (let i = 0; i < len; ++i) {
        // Check for at least 1 uppercase ascii character
        res = res || (src[i] > 64 && src[i] < 91)

        // Don't allow any lowercase ascii characters
        if (src[i] > 96 && src[i] < 123) {return false}
    }

    return res
}

function join() {
    var $ns = $B.args('join', 2, {self: null, iterable: null},
                  arguments),
        self = $ns['self'],
        iterable = $ns['iterable']
    var res = this.$factory(),
        empty = true
    for (var item of $B.make_js_iterator(iterable)) {
        if (empty) {
            empty = false
            res = this.$factory(item)
        } else {
            res = bytes.sq_concat(res, self)
            res = bytes.sq_concat(res, item)
        }
    }
    return res
}

function ljust() {
    // "this" is bytearray or bytes
    var $ = $B.args('ljust', 3, {self: null, width: null, fillbyte: null},
                arguments, {fillbyte: bytes.$factory([32])})

    var self = $.self,
        width = $.width,
        fillbyte = $.fillbyte

    check_buffer(fillbyte)

    var padding = [],
        count = width - self.source.length
    for (var i = 0; i < count; ++i) {
        padding.push(fillbyte.source[0])
    }
    return this.$factory(self.source.concat(padding))
}

function lower(self) {
    $B.meth_noargs(tp(self) + 'lower', arguments)
    var _res = [],
        pos = 0
    for (var i = 0, len = self.source.length; i < len; i++) {
        if (self.source[i]) {_res[pos++] = _lower(self.source[i])}
    }
    return this.$factory(_res)
}

function maketrans() {
    var $ = $B.args('maketrans', 2, {from:null, to: null}, arguments)
    var from = $.from,
        to = $.to
    var _t = []
    to = $B.to_bytes(to)
    // make 'default' translate table
    for (let i = 0; i < 256; i++) {
        _t[i] = i
    }

    // make substitution in the translation table
    for (let i = 0, len = from.source.length; i < len; i++) {
       var _ndx = from.source[i]     //retrieve ascii code of char
       _t[_ndx] = to[i]
    }

    // return the bytes object associated to the 256-elt list
    return this.$factory(_t)
}

function strip(self, cars, lr) {
    if ($B.$isinstance(cars, bytes)) {
        cars = cars.source
    } else if (cars !== ws_cars) {
        $B.RAISE(_b_.TypeError, "Type str doesn't support the buffer API")
    }
    switch (lr) {
        case 'l':
            for (var i = 0, len = self.source.length; i < len; i++) {
                if (cars.indexOf(self.source[i]) == -1) {
                    break
                }
            }
            return this.$factory(self.source.slice(i))
        case 'r':
            for (var i = self.source.length - 1; i >= 0; i--) {
               if (cars.indexOf(self.source[i]) == -1) {
                   break
               }
            }
            return this.$factory(self.source.slice(0, i + 1))
    }
}

function nb_multiply() {
    var $ = $B.args('__mul__', 2, {self: null, value: null}, arguments)

    var self = $.self,
        value = $.value
    // reflected path delivers the ORIGINAL arg order (2 * bytearray)
    if (self.source === undefined && value && value.source !== undefined) {
        var _t = self
        self = value
        value = _t
    }
    var v = $B.PyNumber_Index(value)
    // exactly v repetitions: starting from a copy produced v+1
    var source = []
    for (var i = 0; i < v; i++) {
        for (var item of self.source) {
            source[source.length] = item
        }
    }
    var cls = $B.is_bytes(self) ? _b_.bytes : _b_.bytearray
    return {
        [$B.OB_TYPE]: cls,
        source
    }
}

function nb_remainder() {
    // PEP 461
    var $ = $B.args('__mod__', 2, {self: null, args: null}, arguments)
    var self = $.self,
        args = $.args
    var s = decode(self, "latin-1", "strict"),
        res = $B.printf_format(s, 'bytes', args)
    return _b_.str.tp_funcs.encode(res, "latin-1")
}

function partition() {
    var $ = $B.args('partition', 2, {self:null, sep:null}, arguments)
    var self = $.self,
        sep = $.sep
    check_buffer(sep)

    var len = sep.source.length,
        src = self.source,
        i = bytes_funcs.find(self, sep)

    return _b_.tuple.$factory([
        this.$factory(src.slice(0, i)),
        this.$factory(src.slice(i, i + len)),
        this.$factory(src.slice(i + len))
    ])
}

function removeprefix(self, prefix) {
    var $ = $B.args('removeprefix', 2, {self:null, prefix: null}, arguments)
    var self = $.self,
        prefix = $.prefix
    check_buffer(prefix)
    var seq = get_list_from_bytes_like(prefix)
    var found = true
    for (var i = 0, seq_len = seq.length; i < seq_len; i++) {
        if (self.source[i] != seq[i]) {
            found = false
            break
        }
    }
    if (found) {
        return {
            [$B.OB_TYPE]: $B.get_class(self),
            source: self.source.slice(seq_len)
        }
    }
    return self
}

function removesuffix(self, prefix) {
    var $ = $B.args('removesuffix', 2, {self:null, prefix: null}, arguments)
    var self = $.self,
        prefix = $.prefix
    check_buffer(prefix)
    var seq = get_list_from_bytes_like(prefix)
    var found = true
    var len = self.source.length,
        seq_len = seq.length
    for (var i = 0; i < seq_len; i++) {
        if (self.source[len - seq_len + i] != seq[i]) {
            found = false
            break
        }
    }
    if (found) {
        return {
            [$B.OB_TYPE]: $B.get_class(self),
            source: self.source.slice(0, len - seq_len)
        }
    }
    return self
}

function replace() {
    var $ = $B.args('replace', 4,
                {self: null, old: null, new: null, count: null},
                arguments, {count: -1})
    var res = []
    var self = $.self,
        src = self.source,
        len = src.length,
        old = $.old,
        $new = $.new
    var count = $.count >= 0 ? $.count : src.length

    check_buffer($.old)
    check_buffer($.new)

    for (var i = 0; i < len; i++) {
        if (bytes_funcs.startswith(self, old, i) && count) {
            for (var j = 0; j < $new.source.length; j++) {
                res.push($new.source[j])
            }
            i += (old.source.length - 1)
            count--
        } else {
            res.push(src[i])
        }
    }
    return this.$factory(res)
}

function rjust() {
    var $ = $B.args('rjust', 3, {self: null, width: null, fillbyte: null},
                arguments, {fillbyte: bytes.$factory([32])})

    var self = $.self,
        width = $.width,
        fillbyte = $.fillbyte

    check_buffer(fillbyte)

    var padding = [],
        count = width - self.source.length
    for (var i = 0; i < count; ++i) {
        padding.push(fillbyte.source[0])
    }
    return this.$factory(padding.concat(self.source))
}

function rpartition() {
    var $ = $B.args('rpartition', 2, {self:null, sep:null}, arguments)

    var self = $.self,
        sep = $.sep

    check_buffer(sep)

    var len = sep.source.length,
        src = self.source,
        i = bytes_funcs.rfind(self, sep)

    return _b_.tuple.$factory([
        this.$factory(src.slice(0, i)),
        this.$factory(src.slice(i, i + len)),
        this.$factory(src.slice(i + len))
    ])
}

function rsplit() {
    var $ = $B.args('rsplit', 3, {self:null, sep:null, maxsplit: null},
                arguments, {sep: _b_.None, maxsplit: -1})
    var self = $.self,
        sep = $.sep,
        maxsplit = $.maxsplit
    var cls = this
    var reversed_self = $B.fast_bytes(self.source.toReversed())
    if (! $B.is_int(maxsplit)) {
        $B.RAISE(_b_.ValueError,
            `maxsplit should be int, not ${$B.class_name(maxsplit)}`
        )
    }
    var parts // list of bytes, in reversed order
    if (sep === _b_.None) {
        parts = bytes_split_with_whitespace(cls, reversed_self, maxsplit)
    } else {
        if ($B.$getattr(sep, '__buffer__', $B.NULL) === $B.NULL) {
            $B.RAISE(_b_.TypeError,
                `a bytes-like object is required, not '${$B.class_name(sep)}'`
            )
        }
        var reversed_seps = Array.from($B.make_js_iterator(sep)).reverse()
        parts = bytes_split_with_sep(cls, reversed_self, reversed_seps, maxsplit)
    }
    // restore order
    parts.reverse()
    return $B.$list(parts.map(part => cls.$factory(part.source.toReversed())))
}

function sq_contains(self, other) {
    var [self, other] = self_other_args('__contains__', arguments)
    if (typeof other == "number") {
        return self.source.indexOf(other) > -1
    }
    if (! is_bytes_like(other)) {
        return false
    }
    var seq = get_list_from_bytes_like(other)
    if (self.source.length < seq.length) {
        return false
    }
    var len = self.source.length
    var seq_len = seq.length
    for (var i = 0; i < len - seq_len + 1; i++) {
        var flag = true
        for (var j = 0; j < seq_len; j++) {
            if (self.source[i + j] != seq[j]) {
                flag = false
                break
            }
        }
        if (flag) {
            return true
        }
    }
    return false
}

function split() {
    var $ = $B.args('split', 3, {self:null, sep:null, maxsplit: null},
                arguments, {sep: _b_.None, maxsplit: -1})
    var self = $.self,
        sep = $.sep,
        maxsplit = $.maxsplit
    var cls = this // bytes or bytearray
    if (! $B.is_int(maxsplit)) {
        $B.RAISE(_b_.ValueError,
            `maxsplit should be int, not ${$B.class_name(maxsplit)}`
        )
    }
    var parts = [] // array of arrays of bytes
    if (sep === _b_.None) {
        parts = bytes_split_with_whitespace(cls, self, maxsplit)
    } else {
        if ($B.$getattr(sep, '__buffer__', $B.NULL) === $B.NULL) {
            $B.RAISE(_b_.TypeError,
                `a bytes-like object is required, not '${$B.class_name(sep)}'`
            )
        }
        var seps = Array.from($B.make_js_iterator(sep))
        parts = bytes_split_with_sep(cls, self, seps, maxsplit)
    }
    return $B.$list(parts)
}

function splitlines() {
    var $ = $B.args('splitlines', 2, {self: null, keepends: null},
                arguments, {keepends: false})
    var self = $.self,
        keepends = $.keepends

    var cls = this // bytes or bytearray

    if (!$B.$isinstance(keepends,[_b_.bool, _b_.int])) {
        throw _b_.TypeError('integer argument expected, got '+
            $B.get_class(keepends).__name)
    }
    var keepends = $B.int_value(keepends),
        res = $B.$list([]),
        source = self.source,
        start = 0,
        pos = 0
    if (! source.length) {
        return res
    }
    while (pos < source.length) {
        if (pos < source.length - 1 && source[pos] == 0x0d &&
                source[pos + 1] == 0x0a){
            res.push(cls.$factory(source.slice(start, keepends ? pos + 2 : pos)))
            start = pos = pos + 2
        } else if (source[pos] == 0x0d || source[pos] == 0x0a) {
            res.push(cls.$factory(source.slice(start, keepends ? pos + 1 : pos)))
            start = pos = pos + 1
        } else {
            pos++
        }
    }
    if (start < source.length) {
        res.push(cls.$factory(source.slice(start)))
    }
    return $B.$list(res)
}

function startswith() {
    var $ = $B.args('startswith', 4,
                {self: null, prefix: null, start: null, end: null},
                arguments, {start: _b_.None, end: _b_.None}, null, null)
    var self = $.self,
        prefix = $.prefix,
        [start, end] = search_bounds(self, $.start, $.end)

    var cls = this // bytes or bytearray

    if ($B.$isinstance($.prefix, [bytes, bytearray])) {
        return end - start >= prefix.source.length &&
            matches(self, prefix.source, start)
    } else if ($B.is_tuple(prefix)) {
        // A tuple of prefixes matches if ANY one matches (CPython semantics).
        // The old code concatenated every tuple item into a single bytes and
        // tested that — wrong — and a block-hoisted `let prefix` shadow put the
        // param in the temporal dead zone, so the branch threw "can't access
        // 'prefix' before initialization" before ever returning the wrong
        // answer (bytes.startswith with a tuple, as in json.detect_encoding,
        // hit it). Mirror endswith: test each prefix individually.
        for (let sub of prefix) {
            if (! $B.$isinstance(sub, [bytes, bytearray])) {
                $B.RAISE(_b_.TypeError, "startswith first arg must be " +
                    "bytes or a tuple of bytes, not " + $B.class_name(prefix))
            }
            if (startswith.call(cls, self, sub, start, end)) {
                return true
            }
        }
        return false
    } else {
        $B.RAISE(_b_.TypeError, "startswith first arg must be bytes " +
            "or a tuple of bytes, not " + $B.class_name(prefix))
    }
}

function swapcase(self) {
    $B.meth_noargs(tp(self) + 'swapcase', arguments)
    var src = self.source,
        len = src.length,
        buffer = src.slice()
    var cls = this
    for (var i = 0; i < len; ++i) {
        if (buffer[i] > 96 && buffer[i] < 123) {
            buffer[i] -= 32
        } else if (buffer[i] > 64 && buffer[i] < 91) {
            buffer[i] += 32
        }
    }

    return cls.$factory(buffer)
}

function title(self) {
    $B.meth_noargs(tp(self) + 'title', arguments)
    var cls = this // bytes or bytearray
    var src = self.source,
        len = src.length,
        buffer = src.slice(),
        current_char_is_letter = false,
        prev_char_was_letter = false,
        is_uppercase = false,
        is_lowercase = false

    for (var i = 0; i < len; ++i) {
        is_lowercase = buffer[i] > 96 && buffer[i] < 123
        is_uppercase = buffer[i] > 64 && buffer[i] < 91
        current_char_is_letter = is_lowercase || is_uppercase

        if (current_char_is_letter) {
            if (prev_char_was_letter && is_uppercase) {
                buffer[i] += 32
            } else if (! prev_char_was_letter && is_lowercase) {
                buffer[i] -= 32
            }
        }
        prev_char_was_letter = current_char_is_letter
    }

    return cls.$factory(buffer)
}

function translate() {
    var $ = $B.args('translate', 3, {self: null, table: null, _delete: null},
                arguments, {_delete: $B.NULL})
    var self = $.self,
        table = $.table,
        _delete = $._delete
    var cls = this // bytes or bytearray
    if (_delete === $B.NULL) {
        _delete = []
    } else if ($B.$isinstance(_delete, [bytes, bytearray])) {
        _delete = _delete.source
    } else {
        $B.RAISE(_b_.TypeError, "Type " +
            $B.class_name(_delete) + " doesn't support the buffer API")
    }
    var res = [],
        pos = 0
    if ($B.$isinstance(table, [bytes, bytearray]) && table.source.length == 256) {
       for (var i = 0, len = self.source.length; i < len; i++) {
           if (_delete.indexOf(self.source[i]) > -1) {
               continue
           }
           res[pos++] = table.source[self.source[i]]
       }
    }
    return cls.$factory(res)
}

function upper(self) {
    $B.meth_noargs(tp(self) + 'upper', arguments)
    var _res = [],
        pos = 0
    for (var i = 0, len = self.source.length; i < len; i++) {
        if (self.source[i]) {_res[pos++] = _upper(self.source[i])}
    }
    return main_type(self).$factory(_res)
}

function zfill() {
    var $ = $B.args('zfill', 2, {self: null, width: null}, arguments)
    var self = $.self,
        width = $.width
    var cls = this // bytes or bytearray
    var buffer = self.source.slice(),
        prefix_offset = (buffer[0] == 43 || buffer[0] == 45) ? 1 : 0

    var count = width - self.source.length
    var padding = []
    for (var i = 0; i < count; ++i) {
        padding.push(48)
    }
    buffer.splice.apply(buffer, [prefix_offset, 0].concat(padding))

    return cls.$factory(buffer)
}

function check_exports(self) {
    if (self.exports == 0) {
        return
    }
    /* Check if there is a reference to a memoryview on self

    Since there is no explicit garbage collection, the bytearray might have
    been created but not referenced
    For instance with:

         b = bytearray(b'abc')
         memoryview(b)
         b.extend(b'd')

    the memoryview created in the second line is not referenced, so is
    implicitely garbage-collected, and the 3rd line doesn't raise BufferError

    On the contrary, in the code below where the memoryview is referenced,
    the 3rd line raises BufferError:

        b = bytearray(b'abc')
        x = memoryview(b)
        b.extend(b'd')

    To detect a reference, we scan the current execution frames
    */

    var frame_obj = $B.frame_obj
    var has_exports = false
    while (frame_obj !== null) {
        var locals = frame_obj.frame[1]
        for (var key in locals) {
            try {
                var value = locals[key]
                if ($B.get_class(value) === _b_.memoryview && value.obj === self) {
                    has_exports = true
                    break
                }
            } catch (err) {
                // ignore
            }
        }
        frame_obj = frame_obj.prev
    }
    if (has_exports) {
        if (self.exports) {
            no_resizing()
        }
    } else {
        // would have been set before if there was a garbage collector
        self.exports = 0
    }
}

function decode_error(obj, encoding, start, end, reason) {
    let exc = _b_.UnicodeDecodeError.tp_new(_b_.UnicodeDecodeError)
    _b_.UnicodeDecodeError.tp_init(exc, encoding, obj,
                          start, end, reason)
    return exc
}

bytearray.$factory = function() {
    var res = bytearray.tp_new(bytearray, Array.from(arguments),
        $B.empty_dict())
    res.exports = 0
    return res
}

/* bytearray start */
_b_.bytearray.tp_richcompare = function(self, other, op) {
    if (! $B.$isinstance(other, [_b_.bytearray, _b_.bytes])) {
        return _b_.NotImplemented
    }
    return _b_.list.tp_richcompare(
        $B.$list(self.source), $B.$list(other.source), op)
}

_b_.bytearray.nb_multiply = function() {
    return nb_multiply.apply(null, arguments)
}

_b_.bytearray.nb_remainder = function() {
    var res = nb_remainder.apply(null, arguments)
    res[$B.OB_TYPE] = $B.get_class(self)
    return res
}

_b_.bytearray.sq_ass_item = function(self, arg, value) {
    if (value === $B.NULL) {
        return bytearray_delitem(self, arg)
    }
    if ($B.is_int(arg)) {
        if (! $B.is_int(value)) {
            $B.RAISE(_b_.TypeError, 'an integer is required')
        } else if (value > 255) {
            $B.RAISE(_b_.ValueError, "byte must be in range(0, 256)")
        }
        var pos = arg
        if (arg < 0) {
            pos = self.source.length + pos
        }
        if (pos >= 0 && pos < self.source.length) {
            self.source[pos] = value
        } else {
            $B.RAISE(_b_.IndexError, 'list index out of range')
        }
    } else if ($B.$isinstance(arg, _b_.slice)) {
        var {start, stop} = _b_.slice.$conv_for_seq(arg, self.source.length)
        if (stop > self.source.length) {
            check_exports(self)
        }

        self.source.splice(start, stop - start)

        // copy items in a temporary JS array
        // otherwise, a[:0] = a fails
        try {
            var $temp = _b_.list.$factory(value)
        } catch (err) {
            $B.RAISE(_b_.TypeError, "can only assign an iterable")
        }
        if ($temp.length != stop - start) {
            check_exports(self)
        }
        for (var i = $temp.length - 1; i >= 0; i--) {
            if (! $B.is_int($temp[i])) {
                $B.RAISE(_b_.TypeError, 'an integer is required')
            } else if ($temp[i] > 255) {
                $B.RAISE(_b_.ValueError, "byte must be in range(0, 256)")
            }
        }
        // One splice only -> O(N+M) instead of O(N*M)
        if ($temp.length > 16384) {
            // splice.apply passes every element as a JS argument: a big
            // write (eg a 1 MB pickle frame through BytesIO) blows the
            // engine's argument limit ("too many arguments provided for
            // a function call"). Rebuild through 16K chunks instead.
            var tail = self.source.slice(start)
            self.source.length = start
            for (var k = 0; k < $temp.length; k += 16384) {
                self.source.push.apply(self.source, $temp.slice(k, k + 16384))
            }
            for (var k = 0; k < tail.length; k += 16384) {
                self.source.push.apply(self.source, tail.slice(k, k + 16384))
            }
        } else {
            self.source.splice.apply(self.source, [start, 0].concat($temp))
        }
    } else {
        $B.RAISE(_b_.TypeError, 'list indices must be integer, not ' +
            $B.class_name(arg))
    }
}

_b_.bytearray.tp_repr = function(self) {
    var b = _b_.bytes.tp_repr(self)
    return `bytearray(${b})`
}

_b_.bytearray.tp_hash = _b_.None

_b_.bytearray.tp_str = function(self) {
    return _b_.bytearray.tp_repr(self)
}

_b_.bytearray.tp_iter = function(self) {
    return {
        [$B.OB_TYPE]: $B.bytearray_iterator,
        obj: self,
        len: self.source.length,
        index: -1
    }
}

_b_.bytearray.tp_init = function(self) {

}

_b_.bytearray.tp_new = function(cls, args, kw) {
    return _new(cls, args, kw)
}

_b_.bytearray.nb_inplace_add = function(self, other) {
    if (! $B.$isinstance(other, [_b_.bytearray, _b_.bytes])) {
        $B.RAISE(_b_.TypeError,
            `can't concat ${$B.class_name(other)} to bytearray`
        )
    }
    self.source = self.source.concat(other.source)
    return self
}

_b_.bytearray.nb_inplace_multiply = function(self, value) {
    var v = $B.PyNumber_Index(value)
    var source = self.source.slice()
    for (var i = 1; i < v; i++) {
        for (var item of self.source) {
            source[source.length] = item
        }
    }
    self.source = source
    return self
}

_b_.bytearray.mp_length = function(self) {
    return _b_.bytes.mp_length(self)
}

_b_.bytearray.mp_subscript = function(self, arg) {
    return _b_.bytes.mp_subscript(self, arg)
}

_b_.bytearray.sq_concat = function(self, other) {
    try {
        var other_bytes = $B.to_bytes(other)
    } catch (err) {
        $B.RAISE(_b_.TypeError, `can't concat ${$B.class_name(other)} to bytes`)
    }
    if (other_bytes.length > 0) {
        check_exports(self)
    }
    return {
        [$B.OB_TYPE]: $B.get_class(self),
        source: self.source.concat(other_bytes)
    }
}

_b_.bytearray.sq_contains = function() {
    return sq_contains.apply(null, arguments)
}

_b_.bytearray.bf_getbuffer = function(self) {
    return $B.$call(_b_.memoryview, self)
}

_b_.bytearray.bf_releasebuffer = function(self) {

}

var bytearray_funcs = _b_.bytearray.tp_funcs = {}

bytearray_funcs.__alloc__ = function(self) {

}

bytearray_funcs.__reduce__ = function(self) {
    var s = $B.decode(self, 'latin-1')
    return $B.fast_tuple([bytearray, $B.fast_tuple([s, 'latin-1']), _b_.None])
}

bytearray_funcs.__reduce_ex__ = function(self, protocol) {
    return bytearray_funcs.__reduce__(self)
}

bytearray_funcs.__sizeof__ = function(self) {
    return 60
}

bytearray_funcs.append = function(self, b) {
    check_exports(self)
    if (arguments.length != 2) {$B.RAISE(_b_.TypeError,
        "append takes exactly one argument (" + (arguments.length - 1) +
        " given)")
    }
    if (! $B.is_int(b)) {
        $B.RAISE(_b_.TypeError, "an integer is required")
    }
    if (b > 255) {
        $B.RAISE(_b_.ValueError, "byte must be in range(0, 256)")
    }
    self.source[self.source.length] = b
}

bytearray_funcs.capitalize = function() {
    return capitalize.apply(null, arguments)
}

bytearray_funcs.center = function(self) {
    return center.apply(null, arguments)
}

bytearray_funcs.clear = function(self) {
    $B.meth_noargs('bytearray.clear', arguments)
    check_exports(self)
    self.source = []
}

bytearray_funcs.copy = function(self) {
    $B.meth_noargs('bytearray.copy', arguments)
    return {
        [$B.OB_TYPE]: _b_.bytearray,
        source: self.source.slice()
    }
}

bytearray_funcs.count = function(self) {
    return count.apply(null, arguments)
}

bytearray_funcs.decode = function(self) {
    var $ = $B.args('decode', 3, {self: null, encoding: null, errors: null},
                arguments, {encoding: 'utf-8', errors: 'strict'})
    var self = $.self,
        encoding = $.encoding,
        errors = $.errors
    return $B.String(decode(self, encoding, errors))
}

bytearray_funcs.endswith = function(self) {
    return endswith.apply(null, arguments)
}

bytearray_funcs.expandtabs = function(self) {
    return expandtabs.apply(null, arguments)
}

bytearray_funcs.extend = function(self, b) {
    check_exports(self)
    if (self.in_iteration) {
        // happens in re.finditer()
        no_resizing()
    }
    if ([bytearray, bytes].includes($B.get_class(b))) {
        self.source = self.source.concat(b.source)
        return _b_.None
    }
    for (var item of $B.make_js_iterator(b)) {
        bytearray.append(self, $B.PyNumber_Index(item))
    }
    return _b_.None
}

bytearray_funcs.find = function(self) {
    return find.apply('find', arguments)
}

bytearray_funcs.fromhex = function(self) {
    return fromhex.apply(null, arguments)
}

bytearray_funcs.hex = function(self) {
    return hex.apply(null, arguments)
}

bytearray_funcs.index = function(self) {
    var res = find.apply('find', arguments)
    if (res == -1) {
        $B.RAISE(_b_.ValueError, 'subsection not found')
    }
    return res
}

bytearray_funcs.insert = function(self, pos, b) {
    check_exports(self)
    if (arguments.length != 3) {
        $B.RAISE(_b_.TypeError,
            "insert takes exactly 2 arguments (" + (arguments.length - 1) +
            " given)")
    }
    if (! $B.is_int(b)) {
        $B.RAISE(_b_.TypeError, "an integer is required")
    }
    if (b > 255) {
        $B.RAISE(_b_.ValueError, "byte must be in range(0, 256)")
    }
    _b_.list.tp_funcs.insert(self.source, pos, b)
}

bytearray_funcs.isalnum = function() {
    return isalnum.apply(null, arguments)
}

bytearray_funcs.isalpha = function() {
    return isalpha.apply(null, arguments)
}

bytearray_funcs.isascii = function() {
    return isascii.apply(null, arguments)
}

bytearray_funcs.isdigit = function() {
    return isdigit.apply(null, arguments)
}

bytearray_funcs.islower = function() {
    return islower.apply(null, arguments)
}

bytearray_funcs.isspace = function() {
    return isspace.apply(null, arguments)
}

bytearray_funcs.istitle = function() {
    return istitle.apply(null, arguments)
}

bytearray_funcs.isupper = function() {
    return isupper.apply(null, arguments)
}

bytearray_funcs.join = function() {
    return join.apply(_b_.bytearray, arguments)
}

bytearray_funcs.ljust = function() {
    return ljust.apply(_b_.bytearray, arguments)
}

bytearray_funcs.lower = function(self) {
    return lower.apply(_b_.bytearray, arguments)
}

bytearray_funcs.lstrip = function(self) {
    var $ = $B.args('lstrip', 2, {self: null, cars: null},
                arguments, {cars: ws_cars})
    var self = $.self,
        cars = $.cars
    return strip.call(_b_.bytearray, self, cars, 'l')
}

bytearray_funcs.maketrans = function(self) {
    return maketrans.apply(_b_.bytearray, arguments)
}

bytearray_funcs.partition = function(self) {
    return partition.apply(_b_.bytearray, arguments)
}

bytearray_funcs.pop = function(self) {
    var $ = $B.args('pop', 2, {self:null, index:null},
                arguments, {index: -1})
    var self = $.self,
        index = $.index
    check_exports(self)
    return _b_.list.tp_funcs.pop(self.source, index)
}

bytearray_funcs.remove = function(self) {
    var $ = $B.args('remove', 2, {self: null, value: null}, arguments)
    var self = $.self,
        value = $.value
    value = $B.PyNumber_Index(value)
    if (value > 255) {
        return
    }
    var ix = self.source.indexOf(value)
    if (ix != -1) {
        self.source.splice(ix, 1)
    }
}

bytearray_funcs.removeprefix = function(self, prefix) {
    return removeprefix.apply(null, arguments)
}

bytearray_funcs.removesuffix = function(self) {
    return removesuffix.apply(null, arguments)
}

bytearray_funcs.replace = function(self) {
    return replace.apply(_b_.bytearray, arguments)
}

bytearray_funcs.resize = function(self, size) {
    check_exports(self)
    size = $B.PyNumber_Index(size)
    if (size < 0) {
        $B.RAISE(_b_.ValueError,
            `Can only resize to positive sizes, got -${size}`)
    }
    if (size > self.source.length) {
        for (var i = 0, len = size - self.source.length; i < len; i++) {
            self.source.push(0)
        }
    } else {
        self.source = self.source.slice(0, size)
    }
    return _b_.None
}

bytearray_funcs.reverse = function(self) {
    $B.meth_noargs('bytearray.reverse', arguments)
    self.source.reverse()
}

bytearray_funcs.rfind = function() {
    return find.apply('rfind', arguments)
}

bytearray_funcs.rindex = function(self) {
    var res = find.apply('rfind', arguments)
    if (res == -1) {
        $B.RAISE(_b_.ValueError, 'subsection not found')
    }
    return res
}

bytearray_funcs.rjust = function() {
    return rjust.apply(_b_.bytearray, arguments)
}

bytearray_funcs.rpartition = function(self) {
    return rpartition.apply(_b_.bytearray, arguments)
}

bytearray_funcs.rsplit = function(self) {
    return rsplit.apply(_b_.bytearray, arguments)
}

bytearray_funcs.rstrip = function(self) {
    var $ = $B.args('rstrip', 2, {self: null, cars: null},
                arguments, {cars: ws_cars})
    var self = $.self,
        cars = $.cars
    return strip.call(_b_.bytearray, self, cars, 'r')
}

bytearray_funcs.split = function() {
    return split.apply(_b_.bytearray, arguments)
}

bytearray_funcs.splitlines = function(self) {
    return splitlines.apply(_b_.bytearray, arguments)
}

bytearray_funcs.startswith = function(self) {
    return startswith.apply(_b_.bytearray, arguments)
}

bytearray_funcs.strip = function(self) {
    var $ = $B.args('lstrip', 2, {self: null, cars: null},
                arguments, {cars: ws_cars})
    var self = $.self,
        cars = $.cars
    var stripped_right = strip.call(_b_.bytearray, self, cars, 'r')
    return strip.call(_b_.bytearray, stripped_right, cars, 'l')
}

bytearray_funcs.swapcase = function(self) {
    return swapcase.apply(_b_.bytearray, arguments)
}

bytearray_funcs.title = function(self) {
    return title.apply(_b_.bytearray, arguments)
}

bytearray_funcs.translate = function(self) {
    return translate.apply(_b_.bytearray, arguments)
}

bytearray_funcs.upper = function(self) {
    return upper.apply(null, arguments)
}

bytearray_funcs.zfill = function(self) {
    return zfill.apply(_b_.bytearray, arguments)
}

_b_.bytearray.tp_methods = [
    "__alloc__", "__reduce__", "__reduce_ex__", "__sizeof__", "append",
    "capitalize", "center", "clear", "copy", "count", "decode", "endswith",
    "expandtabs", "extend", "find", "hex", "index", "insert", "isalnum",
    "isalpha", "isascii", "isdigit", "islower", "isspace", "istitle",
    "isupper", "join", "ljust", "lower", "lstrip", "partition", "pop",
    "remove", "replace", "removeprefix", "removesuffix", "resize", "reverse",
    "rfind", "rindex", "rjust", "rpartition", "rsplit", "rstrip", "split",
    "splitlines", "startswith", "strip", "swapcase", "title", "translate",
    "upper", "zfill"
]

_b_.bytearray.classmethods = ["fromhex"]

_b_.bytearray.staticmethods = ["maketrans"]

/* bytearray end */

$B.set_func_names(bytearray, "builtins")


//bytes() (built in function)
var bytes = _b_.bytes
bytes.$buffer_protocol = true
// bytearray is THE canonical read-write buffer (readinto target)
_b_.bytearray.$buffer_protocol = true
bytes.$is_sequence = true

function bytes_split_with_sep(cls, self, seps, maxsplit) {
    var parts = [],
        pos = 0,
        source = self.source,
        len = source.length

    var sep_len = seps.length
    if (sep_len == 0) {
        $B.RAISE(_b_.ValueError, 'empty separator')
    }
    if (self.source.length == 0) {
        return $B.$list([cls.$factory()])
    }
    var acc = []
    var done = false
    while (pos < len) {
        var i = 0,
            found = false
        while (source[pos + i] == seps[i]) {
            i += 1
            if (i == sep_len) {
                found = true
                break
            }
        }
        if (found) {
            parts.push(acc)
            if (maxsplit > 0 && parts.length == maxsplit) {
                parts.push(source.slice(pos + sep_len))
                done = true
                break
            }
            acc = []
            pos += sep_len
        } else {
            acc.push(source[pos])
            pos += 1
        }
    }
    if (! done) {
        parts.push(acc)
    }

    parts = parts.map(t => cls.$factory(t))
    return $B.$list(parts)
}

function bytes_split_with_whitespace(cls, self, maxsplit) {
    var parts = [],
        pos = 0,
        seps,
        source = self.source,
        len = source.length

    maxsplit = $B.int_value(maxsplit)
    var ws = [9, 10, 11, 12, 13, 32]
    // strip leading whitespaces
    while (pos < len && ws.includes(source[pos])) {
        pos++
    }
    if (pos == len) {
        return $B.$list([])
    }
    source = source.slice(pos)
    len = source.length
    if (maxsplit == 0) {
        return $B.$list([cls.$factory(source)])
    }
    // split by consecutive whitespace bytes
    var acc = []
    pos = 0
    while (pos < len) {
        var i = 0,
            found = false
        while (ws.includes(source[pos + i])) {
            i++
        }
        if (i > 0) {
            parts.push(acc)
            acc = []
            pos += i
            if (parts.length == maxsplit) {
                // the rest of the source is the last item
                acc = source.slice(pos)
                pos = len
            }
        } else {
            acc.push(source[pos])
            pos++
        }
    }
    if (acc.length > 0) {
        parts.push(acc)
    }
    parts = parts.map(t => cls.$factory(t))
    return $B.$list(parts)
}

var bytes_iterator = $B.bytes_iterator

/* bytes_iterator start */
$B.bytes_iterator.tp_iter = function(self) {
    return self
}

$B.bytes_iterator.tp_iternext = function*(self){
    self.index++
    if (self.index >= self.len) {
        self.index = Infinity
        return
    }
    yield self.obj.source[self.index]
}

var bytes_iterator_funcs = $B.bytes_iterator.tp_funcs = {}

bytes_iterator_funcs.__length_hint__ = function(self) {
    $B.meth_noargs('bytes_iterator.__length_hint__', arguments)
    return Math.max(0, self.len - self.index - 1)
}

bytes_iterator_funcs.__reduce__ = function(self) {
    $B.meth_noargs('bytes_iterator.__reduce__', arguments)
    return $B.fast_tuple([_b_.iter, $B.fast_tuple([self.obj]), 0])
}

bytes_iterator_funcs.__setstate__ = function(self, value) {
    var index = $B.clip_index(value, 0, self.len)
    if (self.index !== Infinity) {
        self.index = index - 1
    }
    return _b_.None
}

$B.bytes_iterator.tp_methods = ["__length_hint__", "__reduce__", "__setstate__"]

/* bytes_iterator end */

$B.set_func_names(bytes_iterator, 'builtins')

bytes.$getnewargs = function(self) {
    return $B.fast_tuple([bytes_value(self)])
}

bytes.$new = function(cls, source, encoding, errors) {
    // Create an instance of bytes. Called by methods that have already parsed
    // the arguments.
    var self = {[$B.OB_TYPE]: cls},
        int_list = [],
        pos = 0
    if (source === undefined) {
        // empty list
    } else if (typeof source == "number" || $B.is_int(source)) {
        let i = source
        while (i--) {
            int_list[pos++] = 0
        }
    } else {
        if (typeof source == "string" || $B.is_str(source)) {
            if (encoding === undefined) {
                $B.RAISE(_b_.TypeError, "string argument without an encoding")
            }
            int_list = encode(source, encoding || "utf-8", errors || "strict")
        } else {
            if (encoding !== undefined) {
                console.log('encoding', encoding)
                $B.RAISE(_b_.TypeError, "encoding without a string argument")
            }
            // tranform iterable "source" into a list
            var klass = $B.get_class(source)
            if (klass === _b_.list || klass === _b_.tuple) {
                int_list = source
            } else {
                try {
                    int_list = _b_.list.$factory(source)
                } catch (err) {
                    var bytes_method = $B.$getattr(source, '__bytes__', _b_.None)
                    if (bytes_method === _b_.None) {
                        $B.RAISE(_b_.TypeError, "cannot convert " +
                            `'${$B.class_name(source)}' object to bytes`)
                    }
                    var res = $B.$call(bytes_method)
                    if (! $B.is_bytes(res)) {
                        $B.RAISE(_b_.TypeError, `__bytes__ returned ` +
                            `non-bytes (type ${$B.class_name(res)})`)
                    }
                    return res
                }
                for (let i = 0; i < int_list.length; i++) {
                    try {
                        var item = _b_.int.$factory(int_list[i])
                    } catch (err) {
                        $B.RAISE(_b_.TypeError, "'" +
                            $B.class_name(int_list[i]) + "' object " +
                            "cannot be interpreted as an integer 8")
                    }
                    if (item < 0 || item > 255) {
                        $B.RAISE(_b_.ValueError, "bytes must be in range" +
                            "(0, 256)")
                    }
                }
            }
        }
    }
    self.source = int_list
    self.encoding = encoding
    self.errors = errors
    return self
}

var _lower = function(char_code) {
    if (char_code >= 65 && char_code <= 90) {
        return char_code + 32
    } else {
        return char_code
    }
}

var _upper = function(char_code) {
    if (char_code >= 97 && char_code <= 122) {
        return char_code - 32
    } else {
        return char_code
    }
}

function $UnicodeEncodeError(encoding, code_point, position, reason) {
    $B.RAISE(_b_.UnicodeEncodeError, "'" + encoding +
        "' codec can't encode character " + _b_.hex(code_point) +
        " in position " + position +
        (reason ? ": " + reason : ""))
}

function _hex(_int) {
    var h = _int.toString(16)
    return '0x' + '0'.repeat(2 - h.length) + h
}

var aliases = {
    ascii: ['646', 'us-ascii'],
    big5: ['big5-tw', 'csbig5'],
    big5hkscs: ['big5-hkscs', 'hkscs'],
    cp037: ['IBM037', 'IBM039'],
    cp273: ['273', 'IBM273', 'csIBM273'],
    cp424: ['EBCDIC-CP-HE', 'IBM424'],
    cp437: ['437', 'IBM437'],
    cp500: ['EBCDIC-CP-BE', 'EBCDIC-CP-CH', 'IBM500'],
    cp775: ['IBM775'],
    cp850: ['850', 'IBM850'],
    cp852: ['852', 'IBM852'],
    cp855: ['855', 'IBM855'],
    cp857: ['857', 'IBM857'],
    cp858: ['858', 'IBM858'],
    cp860: ['860', 'IBM860'],
    cp861: ['861', 'CP-IS', 'IBM861'],
    cp862: ['862', 'IBM862'],
    cp863: ['863', 'IBM863'],
    cp864: ['IBM864'],
    cp865: ['865', 'IBM865'],
    cp866: ['866', 'IBM866'],
    cp869: ['869', 'CP-GR', 'IBM869'],
    cp932: ['932', 'ms932', 'mskanji', 'ms-kanji'],
    cp949: ['949', 'ms949', 'uhc'],
    cp950: ['950', 'ms950'],
    cp1026: ['ibm1026'],
    cp1125: ['1125', 'ibm1125', 'cp866u', 'ruscii'],
    cp1140: ['ibm1140'],
    cp1250: ['windows-1250'],
    cp1251: ['windows-1251'],
    cp1252: ['windows-1252'],
    cp1253: ['windows-1253'],
    cp1254: ['windows-1254'],
    cp1255: ['windows-1255'],
    cp1256: ['windows-1256'],
    cp1257: ['windows-1257'],
    cp1258: ['windows-1258'],
    euc_jp: ['eucjp', 'ujis', 'u-jis'],
    euc_jis_2004: ['jisx0213', 'eucjis2004'],
    euc_jisx0213: ['eucjisx0213'],
    euc_kr: ['euckr', 'korean', 'ksc5601', 'ks_c-5601', 'ks_c-5601-1987', 'ksx1001', 'ks_x-1001'],
    gb2312: ['chinese', 'csiso58gb231280', 'euc-cn', 'euccn', 'eucgb2312-cn', 'gb2312-1980', 'gb2312-80', 'iso-ir-58'],
    gbk: ['936', 'cp936', 'ms936'],
    gb18030: ['gb18030-2000'],
    hz: ['hzgb', 'hz-gb', 'hz-gb-2312'],
    iso2022_jp: ['csiso2022jp', 'iso2022jp', 'iso-2022-jp'],
    iso2022_jp_1: ['iso2022jp-1', 'iso-2022-jp-1'],
    iso2022_jp_2: ['iso2022jp-2', 'iso-2022-jp-2'],
    iso2022_jp_2004: ['iso2022jp-2004', 'iso-2022-jp-2004'],
    iso2022_jp_3: ['iso2022jp-3', 'iso-2022-jp-3'],
    iso2022_jp_ext: ['iso2022jp-ext', 'iso-2022-jp-ext'],
    iso2022_kr: ['csiso2022kr', 'iso2022kr', 'iso-2022-kr'],
    latin_1: ['iso-8859-1', 'iso8859-1', '8859', 'cp819', 'latin', 'latin1', 'L1'],
    iso8859_2: ['iso-8859-2', 'latin2', 'L2'],
    iso8859_3: ['iso-8859-3', 'latin3', 'L3'],
    iso8859_4: ['iso-8859-4', 'latin4', 'L4'],
    iso8859_5: ['iso-8859-5', 'cyrillic'],
    iso8859_6: ['iso-8859-6', 'arabic'],
    iso8859_7: ['iso-8859-7', 'greek', 'greek8'],
    iso8859_8: ['iso-8859-8', 'hebrew'],
    iso8859_9: ['iso-8859-9', 'latin5', 'L5'],
    iso8859_10: ['iso-8859-10', 'latin6', 'L6'],
    iso8859_11: ['iso-8859-11', 'thai'],
    iso8859_13: ['iso-8859-13', 'latin7', 'L7'],
    iso8859_14: ['iso-8859-14', 'latin8', 'L8'],
    iso8859_15: ['iso-8859-15', 'latin9', 'L9'],
    iso8859_16: ['iso-8859-16', 'latin10', 'L10'],
    johab: ['cp1361', 'ms1361'],
    kz1048: ['kz_1048', 'strk1048_2002', 'rk1048'],
    mac_cyrillic: ['maccyrillic'],
    mac_greek: ['macgreek'],
    mac_iceland: ['maciceland'],
    mac_latin2: ['maclatin2', 'maccentraleurope', 'mac_centeuro'],
    mac_roman: ['macroman', 'macintosh'],
    mac_turkish: ['macturkish'],
    ptcp154: ['csptcp154', 'pt154', 'cp154', 'cyrillic-asian'],
    shift_jis: ['csshiftjis', 'shiftjis', 'sjis', 's_jis'],
    shift_jis_2004: ['shiftjis2004', 'sjis_2004', 'sjis2004'],
    shift_jisx0213: ['shiftjisx0213', 'sjisx0213', 's_jisx0213'],
    utf_32: ['U32', 'utf32'],
    utf_32_be: ['UTF-32BE'],
    utf_32_le: ['UTF-32LE'],
    utf_16: ['U16', 'utf16'],
    utf_16_be: ['UTF-16BE'],
    utf_16_le: ['UTF-16LE'],
    utf_7: ['U7', 'unicode-1-1-utf-7'],
    utf_8: ['U8', 'UTF', 'utf8', 'cp65001'],
    mbcs: ['ansi', 'dbcs'],
    bz2_codec: ['bz2'],
    hex_codec: ['hex'],
    quopri_codec: ['quopri', 'quotedprintable', 'quoted_printable'],
    uu_codec: ['uu'],
    zlib_codec: ['zip', 'zlib'],
    rot_13: ['rot13']
}

var codecs_aliases = {}
for (var name in aliases) {
    for (var alias of aliases[name]) {
        codecs_aliases[alias.toLowerCase().replace(/-/g, '_')] = name
    }
}

function normalise(encoding) {
    // lowercase, replace " " and "-" by "-"
    var enc = encoding.toLowerCase()
                      .replace(/ /g, '_')
                      .replace(/-/g, '_')
    // replace aliases by name, eg 'rot13' by 'rot_13'
    if (codecs_aliases[enc] !== undefined) {
        enc = codecs_aliases[enc]
    }
    return enc
}

function load_decoder(enc) {
    // load table from Lib/encodings/<enc>.py
    if (to_unicode[enc] === undefined) {
        var mod = _b_.__import__("encodings." + enc)
        var enc_mod = $B.module_getattr(mod, enc)
        if (enc_mod !== $B.NULL) {
            var getregentry = $B.module_getattr(enc_mod, 'getregentry')
            if (getregentry !== $B.NULL) {
                to_unicode[enc] = $B.$getattr($B.$call(getregentry), "decode")
            }
        }
    }
}

function load_encoder(enc) {
    // load table from encodings/<enc>.py
    if (from_unicode[enc] === undefined) {
        var mod = _b_.__import__("encodings." + enc)
        var enc_mod = $B.module_getattr(mod, enc)
        if (enc_mod !== $B.NULL) {
            var getregentry = $B.module_getattr(enc_mod, 'getregentry')
            if (getregentry !== $B.NULL) {
                from_unicode[enc] = $B.$getattr($B.$call(getregentry), "encode")
            }
        }
    }
}

var decode = $B.decode = function(obj, encoding, errors) {
    var s = "",
        b = obj.source,
        enc = normalise(encoding)
    switch (enc) {
      case "utf_8":
      case "utf-8":
      case "utf8":
      case "U8":
      case "UTF":
          if (globalThis.TextDecoder) {
              var decoder = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}),
                  array = new Uint8Array(b)
              try {
                  return decoder.decode(array)
              } catch (err) {
                  // handled below; TextDecoder doesn't provide the same
                  // information as Python
              }
          }
          var pos = 0,
              err_info
          while (pos < b.length) {
              let byte = b[pos]
              err_info = null
              if (!(byte & 0x80)) {
                  // Most significant bit = 0
                  s += String.fromCodePoint(byte)
                  pos++
              } else if ((byte >> 5) == 6) {
                  // Expect 2 bytes with the 2nd of the form 10xxxxxx
                  if (b[pos + 1] === undefined) {
                      err_info = [byte, pos, "end"]
                  } else if ((b[pos + 1] & 0xc0) != 0x80) {
                      err_info = [byte, pos, "continuation"]
                  }
                  if (err_info !== null) {
                      if (errors == "ignore") {
                          pos++
                      } else {
                          throw decode_error(obj, enc,
                              err_info[1], err_info[1] + 1,
                              err_info[2] == "end" ? ": unexpected end of data" :
                                  ": invalid continuation byte")
                      }
                  } else {
                      let cp = byte & 0x1f
                      cp <<= 6
                      cp += b[pos + 1] & 0x3f
                      s += String.fromCodePoint(cp)
                      pos += 2
                  }
              } else if ((byte >> 4) == 14) {
                  // 3 bytes with the 2nd and 3d of the form 10xxxxxx
                  if (b[pos + 1] === undefined) {
                      err_info = [byte, pos, "end", pos + 1]
                  } else if ((b[pos + 1] & 0xc0) != 0x80) {
                      err_info = [byte, pos, "continuation", pos + 2]
                  } else if (b[pos + 2] === undefined) {
                      err_info = [byte, pos + '-' + (pos + 1), "end", pos + 2]
                  } else if ((b[pos + 2] & 0xc0) != 0x80) {
                      err_info = [byte, pos, "continuation", pos + 3]
                  }
                  if (err_info !== null) {
                      if (errors == "ignore") {
                          pos = err_info[3]
                      } else if (errors == "surrogateescape") {
                          for (let i = pos; i < err_info[3]; i++) {
                              s += String.fromCodePoint(0xdc80 + b[i] - 0x80)
                          }
                          pos = err_info[3]
                      } else {
                          throw decode_error(obj, enc,
                              err_info[3], err_info[3] + 1,
                              err_info[2] == "end" ? ": unexpected end of data" :
                                  ": invalid continuation byte")
                      }
                  } else {
                      let cp = byte & 0xf
                      cp = cp << 12
                      cp += (b[pos + 1] & 0x3f) << 6
                      cp += b[pos + 2] & 0x3f
                      s += String.fromCodePoint(cp)
                      pos += 3
                  }
              } else if ((byte >> 3) == 30) {
                  // 4 bytes, 1st of the form 11110xxx and 3 next 10xxxxxx
                  if (b[pos + 1] === undefined) {
                      err_info = [byte, pos, "end", pos + 1]
                  } else if ((b[pos + 1] & 0xc0) != 0x80) {
                      err_info = [byte, pos, "continuation", pos + 2]
                  } else if (b[pos + 2] === undefined) {
                      err_info = [byte, pos + '-' + (pos + 1), "end", pos + 2]
                  } else if ((b[pos + 2] & 0xc0) != 0x80) {
                      err_info = [byte, pos, "continuation", pos + 3]
                  } else if (b[pos + 3] === undefined) {
                      err_info = [byte,
                                  pos + '-' + (pos + 1) + '-' + (pos + 2),
                                  "end", pos + 3]
                  }
                  if (err_info !== null) {
                      if (errors == "ignore") {
                          pos = err_info[3]
                      } else if (errors == "surrogateescape") {
                          for (let i = pos; i < err_info[3]; i++) {
                              s += String.fromCodePoint(0xdc80 + b[i] - 0x80)
                          }
                          pos = err_info[3]
                      } else {
                          throw decode_error(obj, enc, err_info[3],
                              err_info[3] + 1,
                              err_info[2] == "end" ? ": unexpected end of data" :
                                  ": invalid continuation byte")
                      }
                  } else {
                      let cp = byte & 0xf
                      cp = cp << 18
                      cp += (b[pos + 1] & 0x3f) << 12
                      cp += (b[pos + 2] & 0x3f) << 6
                      cp += (b[pos + 3] & 0x3f)
                      s += String.fromCodePoint(cp)
                      pos += 4
                  }

              } else {
                  if (errors == "ignore") {
                      pos++
                  } else if (errors == "surrogateescape") {
                      s += String.fromCodePoint(0xdc80 + b[pos] - 0x80)
                      pos++
                  } else {
                      throw decode_error(obj, enc, pos, pos + 1,
                          'invalid start byte')
                  }
              }
          }
          return s
      case "utf_8_sig": {
          // The Lib/_codecs.py fall-backs for utf-16 / utf-32 / utf-8-sig are
          // broken, so decode these encodings here, like utf-8 / latin-1 above.
          let bom = b[0] == 0xef && b[1] == 0xbb && b[2] == 0xbf
          return decode({source: bom ? b.slice(3) : b}, 'utf-8', errors)
      }
      case "utf_16":
      case "utf_16_le":
      case "utf_16_be": {
          let label = enc == 'utf_16_be' ? 'utf-16be' : 'utf-16le',
              strip = enc == 'utf_16'
          if (strip && b[0] == 0xfe && b[1] == 0xff) {
              label = 'utf-16be'
          }
          return new TextDecoder(label,
              {fatal: errors == 'strict', ignoreBOM: !strip}).decode(new Uint8Array(b))
      }
      case "utf_32":
      case "utf_32_le":
      case "utf_32_be": {
          let little = enc != 'utf_32_be',
              start = 0
          if (enc == 'utf_32') {
              if (b[2] == 0xfe && b[3] == 0xff) {
                  little = false
                  start = 4
              } else if (b[0] == 0xff && b[1] == 0xfe) {
                  start = 4
              }
          }
          let view = new DataView(new Uint8Array(b).buffer)
          for (let i = start; i + 3 < b.length; i += 4) {
              s += String.fromCodePoint(view.getUint32(i, little))
          }
          return s
      }
      case "latin_1":
      case "iso8859":
      case "windows1252":
      case "iso-8859-1":
      case "iso8859-1":
      case "8859":
      case "cp819":
      case "latin":
      case "latin1":
      case "L1":
          for (let item of b) {
              s += String.fromCharCode(item)
          }
          break
      case "unicode_escape":
          // obj is str or bytes
          if ([bytes, bytearray].includes($B.get_class(obj))) {
              obj = decode(obj, "latin-1", "strict")
          }
          var simple_escapes = {'\\': '\\', "'": "'", '"': '"',
              'a': '\u0007', 'b': '\b', 'f': '\f', 'n': '\n', 'r': '\r',
              't': '\t', 'v': '\v'}
          return obj.replace(
              /\\(x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4}|U[0-9a-fA-F]{8}|[0-7]{1,3}|[\s\S])/g,
              function(seq, esc) {
                  var car = esc[0]
                  if ('xuU'.includes(car) && esc.length > 1) {
                      return String.fromCodePoint(parseInt(esc.substr(1), 16))
                  } else if (car >= '0' && car <= '7') {
                      return String.fromCharCode(parseInt(esc, 8))
                  }
                  // an unknown escape sequence is left as is
                  return simple_escapes.hasOwnProperty(car) ?
                      simple_escapes[car] : seq
              })
      case "raw_unicode_escape":
          let str = decode(obj, "latin-1", "strict")
          let uni_re = /(\\U)([a-fA-F0-9]{0,8})|(\\u)([a-fA-F0-9]{0,4})/g
          let start = 0
          for (let mo of str.matchAll(uni_re)) {
              s += str.substring(start, mo.index)
              if (mo[1] == '\\U') {
                  if (mo[2].length < 8) {
                      throw decode_error(obj, enc,
                          mo.index, mo.index + mo[0].length - 1,
                          'truncated \\UXXXXXXXX escape')
                  }
                  let cp = parseInt(mo[2], 16)
                  if (cp > 0x10ffff) {
                      throw decode_error(obj, enc,
                          mo.index, mo.index + mo[0].length - 1,
                          '\\Uxxxxxxxx out of range')
                  }
                  s += String.fromCodePoint(cp)
                  start = mo.index + mo[0].length
              } else {
                  if (mo[4].length < 4) {
                      throw decode_error(obj, enc,
                          mo.index, mo.index + mo[0].length - 1,
                          'truncated \\uXXXX escape')
                  }
                  let cp = parseInt(mo[4], 16)
                  s += String.fromCodePoint(cp)
                  start = mo.index + mo[0].length
              }
          }
          s += str.substr(start)
          return s
      case "ascii":
          for (let i = 0, len = b.length; i < len; i++) {
              let cp = b[i]
              if (cp <= 127) {
                  s += String.fromCharCode(cp)
              } else {
                  if (errors == "ignore") {
                      // ignore
                  } else if (errors == "backslashreplace") {
                      s += '\\x' + cp.toString(16)
                  } else {
                      throw decode_error(obj, enc, i, i + 1,
                          'ordinal not in range(128)')
                  }
              }
          }
          break
      default:
          try {
              load_decoder(enc)
          } catch (err) {
              console.log('error in load decoder', enc, err)
              $B.RAISE(_b_.LookupError, "unknown encoding: " + enc)
          }
          var decoded = $B.$call(to_unicode[enc], obj)[0]
          for (let i = 0, len = decoded.length; i < len; i++) {
              if (decoded.codePointAt(i) == 0xfffe) {
                  $B.RAISE(_b_.UnicodeDecodeError, "'charmap' codec " +
                      `can't decode byte ${_hex(b[i])} in position ${i}: ` +
                      "character maps to <undefined>")
              }
          }
          return decoded
    }
    return s
}

var encode = $B.encode = function() {
    var $ = $B.args("encode", 3, {s: null, encoding: null, errors: null},
                arguments, {encoding: "utf-8", errors:"strict"})
    var s = $.s,
        encoding = $.encoding,
        errors = $.errors
    var t = [],
        pos = 0,
        enc = normalise(encoding)

    switch (enc) {
        case "utf-8":
        case "utf_8":
        case "utf8":
            if (errors == 'surrogatepass') {
                // TextEncoder replaces a lone surrogate with U+FFFD; encode it
                // as its 3-byte WTF-8 instead (for...of yields a lone surrogate
                // and combines valid pairs into an astral code point).
                for (var ch of s) {
                    var cp = ch.codePointAt(0)
                    if (cp <= 0x7f) {
                        t.push(cp)
                    } else if (cp <= 0x7ff) {
                        t.push(0xc0 + (cp >> 6), 0x80 + (cp & 0x3f))
                    } else if (cp <= 0xffff) {
                        t.push(0xe0 + (cp >> 12), 0x80 + ((cp >> 6) & 0x3f),
                                 0x80 + (cp & 0x3f))
                    } else {
                        t.push(0xf0 + (cp >> 18), 0x80 + ((cp >> 12) & 0x3f),
                                 0x80 + ((cp >> 6) & 0x3f), 0x80 + (cp & 0x3f))
                    }
                }
                break
            }
            if (errors == 'strict') {
                // TextEncoder yields U+FFFD for a lone surrogate; CPython raises.
                // A valid pair is consumed by the first alternative, so group 1
                // captures only a lone surrogate.
                var m, re = /[\ud800-\udbff][\udc00-\udfff]|([\ud800-\udfff])/g
                while (m = re.exec(s)) {
                    if (m[1]) {
                        $UnicodeEncodeError(encoding, m[1].charCodeAt(0),
                            m.index, "surrogates not allowed")
                    }
                }
            }
            if (globalThis.TextEncoder) {
                var encoder = new TextEncoder('utf-8', {fatal: true})
                try {
                    var array = encoder.encode(s)
                    return fast_bytes(Array.from(array))
                } catch (err) {
                    // handled below; TextDecoder doesn't provide the same
                    // information as Python
                }
            }
            for (let i = 0, len = s.length; i < len; i++) {
                let cp = s.charCodeAt(i)
                if (cp <= 0x7f) {
                    t.push(cp)
                } else if (cp <= 0x7ff) {
                    t.push(0xc0 + (cp >> 6),
                             0x80 + (cp & 0x3f))
                } else if (cp <= 0xffff) {
                    t.push(0xe0 + (cp >> 12),
                             0x80 + ((cp & 0xfff) >> 6),
                             0x80 + (cp & 0x3f))
                } else {
                    console.log("4 bytes")
                }
            }
            break
        case "utf_8_sig":
            t.push(0xef, 0xbb, 0xbf)
            for (let byte of encode(s, 'utf-8', errors).source) {
                t.push(byte)
            }
            break
        case "utf_16":
        case "utf_16_le":
        case "utf_16_be": {
            let be = enc == 'utf_16_be'
            if (enc == 'utf_16') {
                t.push(0xff, 0xfe)
            }
            for (let i = 0; i < s.length; i++) {
                let u = s.charCodeAt(i)
                if (be) {
                    t.push((u >> 8) & 0xff, u & 0xff)
                } else {
                    t.push(u & 0xff, (u >> 8) & 0xff)
                }
            }
            break
        }
        case "utf_32":
        case "utf_32_le":
        case "utf_32_be": {
            let be = enc == 'utf_32_be'
            if (enc == 'utf_32') {
                t.push(0xff, 0xfe, 0, 0)
            }
            for (let ch of s) {
                let cp = ch.codePointAt(0)
                if (be) {
                    t.push((cp >> 24) & 0xff, (cp >> 16) & 0xff,
                           (cp >> 8) & 0xff, cp & 0xff)
                } else {
                    t.push(cp & 0xff, (cp >> 8) & 0xff,
                           (cp >> 16) & 0xff, (cp >> 24) & 0xff)
                }
            }
            break
        }
        case "latin":
        case "latin1":
        case "latin-1":
        case "latin_1":
        case "L1":
        case "iso8859":
        case "iso8859_1":
        case "iso_8859_1":
        case "8859":
        case "cp819":
        case "windows1252":
            for (let i = 0, len = s.length; i < len; i++) {
                let cp = s.charCodeAt(i) // code point
                if (cp <= 255) {
                    t[pos++] = cp
                } else if (errors != "ignore") {
                    $UnicodeEncodeError(encoding, i)
                }
            }
            break
        case "ascii":
          for (let i = 0, len = _b_.str.mp_length(s); i < len; i++) {
              let cp = s.charCodeAt(i), // code point
                  char = _b_.str.mp_subscript(s, i)
              if (cp <= 127) {
                  t[pos++] = cp
              } else if (errors == "backslashreplace") {
                  let hex = _b_.hex(_b_.ord(char))
                  if (hex.length < 5) {
                      hex = '\\x' + '0'.repeat(4 - hex.length) + hex.substr(2)
                  } else if (hex.length < 7) {
                      hex = '\\u' + '0'.repeat(6 - hex.length) + hex.substr(2)
                  } else {
                      hex = '\\U' + '0'.repeat(10 - hex.length) + hex.substr(2)
                  }
                  for (let char of hex) {
                      t[pos++] = char.charCodeAt(0)
                  }
              } else if (errors !== 'ignore') {
                  $UnicodeEncodeError(encoding, i)
              }
          }
          break
        case "unicode_escape":
          var escapes = {'\\': '\\\\', '\n': '\\n', '\r': '\\r', '\t': '\\t'}
          for (let char of s) {
              let cp = char.codePointAt(0),
                  esc = escapes[char]
              if (esc === undefined) {
                  if (cp >= 0x20 && cp < 0x7f) {
                      esc = char
                  } else if (cp < 0x100) {
                      esc = '\\x' + cp.toString(16).padStart(2, '0')
                  } else if (cp < 0x10000) {
                      esc = '\\u' + cp.toString(16).padStart(4, '0')
                  } else {
                      esc = '\\U' + cp.toString(16).padStart(8, '0')
                  }
              }
              for (let j = 0; j < esc.length; j++) {
                  t[pos++] = esc.charCodeAt(j)
              }
          }
          break
        case "raw_unicode_escape":
          for (let i = 0, len = s.length; i < len; i++) {
              let cp = s.charCodeAt(i) // code point
              if (cp < 256) {
                  t[pos++] = cp
              } else {
                  let us = cp.toString(16)
                  if (us.length % 2) {
                      us = "0" + us
                  }
                  us = "\\u" + us
                  for (let j = 0; j < us.length; j++) {
                      t[pos++] = us.charCodeAt(j)
                  }
              }
          }
          break
        default:
            try {
                load_encoder(enc)
            } catch (err) {
                $B.RAISE(_b_.LookupError, "unknown encoding: " + encoding)
            }
            return $B.$call(from_unicode[enc], s)[0]
    }
    return fast_bytes(t)
}

function fast_bytes(t) {
    return {
        [$B.OB_TYPE]: _b_.bytes,
        source: t ?? []
    }
}

$B.fast_bytes = fast_bytes

bytes.$factory = function() {
    var [args, kw] = $B.parse_args_kw('bytes', arguments)
    return bytes.tp_new(bytes, Array.from(args), kw)
}

/* bytes start */
_b_.bytes.tp_richcompare = function(self, other, op) {
    if (! $B.is_bytes(other)) {
        return _b_.NotImplemented
    }
    return _b_.list.tp_richcompare(
        $B.$list(self.source), $B.$list(other.source), op)
}

_b_.bytes.nb_multiply = function() {
    var $ = $B.args('__mul__', 2, {self: null, other: null}, arguments)
    // slot convention: arguments arrive in the ORIGINAL order, so on the
    // reflected path (46 * b'!' -> __rmul__) self is the int — handle
    // either side, like CPython's bytes_repeat.
    var _self = $.self,
        _other = $.other
    if (_self.source === undefined && _other && _other.source !== undefined) {
        var _t = _self
        _self = _other
        _other = _t
    }
    var other = $B.PyNumber_Index(_other)
    var t = [],
        source = _self.source,
        slen = source.length
    for (var i = 0; i < other; i++) {
        for (var j = 0; j < slen; j++) {
            t.push(source[j])
        }
    }
    var res = bytes.$factory()
    res.source = t
    return res
}

_b_.bytes.nb_remainder = function() {
    return nb_remainder.apply(null, arguments)
}

_b_.bytes.tp_repr = function(self) {
    var t = $B.special_string_repr, // in brython_builtins.js
        res = ""
    for (var i = 0, len = self.source.length; i < len; i++) {
        var s = self.source[i]
        if (t[s] !== undefined) {
            res += t[s]
        } else if (s < 32 || s >= 128) {
            var hx = s.toString(16)
            hx = (hx.length == 1 ? '0' : '') + hx
            res += '\\x' + hx
        } else if (s == "\\".charCodeAt(0)) {
            res += "\\\\"
        } else {
            res += String.fromCharCode(s)
        }
    }
    if (res.indexOf("'") > -1 && res.indexOf('"') == -1) {
        return 'b"' + res + '"'
    } else {
        return "b'" + res.replace(new RegExp("'", "g"), "\\'")  + "'"
    }
}

_b_.bytes.tp_hash = function(self) {
    if (self === undefined) {
        return bytes.__hashvalue__ || $B.$py_next_hash--  // for hash of str$
    }

    //http://stackoverflow.com/questions/2909106/python-whats-a-correct-and-good-$
    // this implementation for strings maybe good enough for us..
    var hash = 1
    for (var i = 0, len = self.source.length; i < len; i++) {
        hash = (101 * hash + self.source[i]) & 0xFFFFFFFF
    }

    return hash
}

_b_.bytes.tp_str = function(self) {
    return _b_.bytes.tp_repr(self)
}

_b_.bytes.tp_iter = function(self) {
    return {
        [$B.OB_TYPE]: bytes_iterator,
        obj: self,
        len: self.source.length,
        index: -1
    }
}

_b_.bytes.tp_new = function(cls, args, kw) {
    return _new(cls, args, kw)
}

_b_.bytes.mp_length = function(self) {
    return self.source.length
}

_b_.bytes.mp_subscript = function(self, arg) {
    if ($B.is_int(arg)) {
        arg = $B.int_value(arg)
        let pos = arg
        if (arg < 0) {
            pos = self.source.length + pos
        }
        if (pos >= 0 && pos < self.source.length) {
            return self.source[pos]
        }
        $B.RAISE(_b_.IndexError, "index out of range")
    } else if ($B.$isinstance(arg, _b_.slice)) {
        let s = _b_.slice.$conv_for_seq(arg, self.source.length)
        var start = s.start,
            stop = s.stop,
            step = s.step
        // a bytearray slice yields a bytearray, a bytes slice yields bytes
        var cls = $B.$isinstance(self, bytearray) ? bytearray : bytes
        let res = [],
            pos = 0
        if (step > 0) {
            stop = Math.min(stop, self.source.length)
            if (stop <= start) {
                return cls.$factory([])
            }
            for (let i = start; i < stop; i += step) {
                res[pos++] = self.source[i]
            }
        } else {
            if (stop >= start) {
                return cls.$factory([])
            }
            stop = Math.max(0, stop)
            for (let i = start; i >= stop; i += step) {
                res[pos++] = self.source[i]
            }
        }
        return cls.$factory(res)
    }
    $B.RAISE(_b_.TypeError,
        `byte indices must be integers or slices, not ${$B.class_name(arg)}`
    )
}

_b_.bytes.sq_concat = function(self, other) {
    var $ = $B.args('__add__', 2, {self: null, other: null}, arguments)
    var self = $.self,
        other = $.other
    if (! is_bytes_like(other)) {
        $B.RAISE(_b_.TypeError, `can't concat ${$B.class_name(other)} to bytes`)
    }
    return {
        [$B.OB_TYPE]: $B.get_class(self),
        source: self.source.concat(get_list_from_bytes_like(other))
    }
}

_b_.bytes.sq_contains = function(self, other) {
    if (typeof other == "number") {
        return self.source.indexOf(other) > -1
    }
    if (self.source.length < other.source.length) {
        return false
    }
    // subsequence search via native String.indexOf — the previous loop
    // compared the needle shifted against the start of the haystack
    // (swapped indices), so multi-byte needles never matched; bytes map
    // 1:1 to latin-1 code units (chunked to respect the arg-count limit)
    var to_str = function(src) {
        var parts = []
        for (var k = 0; k < src.length; k += 32768) {
            parts.push(String.fromCharCode.apply(null,
                Array.prototype.slice.call(src, k, k + 32768)))
        }
        return parts.join('')
    }
    return to_str(self.source).indexOf(to_str(other.source)) > -1
}

_b_.bytes.bf_getbuffer = function(self, flags) {
    return $B.$call(_b_.memoryview, self)
}

var bytes_funcs = _b_.bytes.tp_funcs = {}

bytes_funcs.__sizeof__ = function(self) {
    // CPython: 33 (the PyBytesObject header) + one byte per item.
    // 33 is the 64-bit build value (Brython emulates a 64-bit CPython;
    // a 32-bit build, e.g. Pyodide, says 17 + len)
    return 33 + (self.source ? self.source.length : 0)
}

bytes_funcs.__bytes__ = function(self) {
    if ($B.exact_type(self, _b_.bytes)) {
        return self
    }
    return {
        [$B.OB_TYPE]: _b_.bytes,
        source: self.source.slice()
    }
}

bytes_funcs.__getnewargs__ = function(self) {
    $B.meth_noargs('bytes.__getnewargs__', arguments)
    return bytes.$getnewargs(self)
}

bytes_funcs.capitalize = function(self) {
    return capitalize.apply(null, arguments)
}

bytes_funcs.center = function(self) {
    return center.apply(null, arguments)
}

bytes_funcs.count = function(self) {
    return count.apply(null, arguments)
}

bytes_funcs.decode = function(self) {
    var $ = $B.args('decode', 3, {self: null, encoding: null, errors: null},
                arguments, {encoding: 'utf-8', errors: 'strict'})
    var self = $.self,
        encoding = $.encoding,
        errors = $.errors
    return $B.String(decode(self, encoding, errors))
}

bytes_funcs.endswith = function(self) {
    return endswith.apply(null, arguments)
}

bytes_funcs.expandtabs = function(self) {
    return expandtabs.apply(null, arguments)
}

bytes_funcs.find = function(self, sub) {
    return find.apply('find', arguments)
}

bytes_funcs.fromhex = function(self) {
    return fromhex.apply(null, arguments)
}

bytes_funcs.hex = function() {
    return hex.apply(null, arguments)
}

bytes_funcs.index = function() {
    var index = find.apply('find', arguments)
    if (index == -1) {
        $B.RAISE(_b_.ValueError, "subsection not found")
    }
    return index
}

bytes_funcs.isalnum = function() {
    return isalnum.apply(null, arguments)
}

bytes_funcs.isalpha = function() {
    return isalpha.apply(null, arguments)
}

bytes_funcs.isascii = function() {
    return isascii.apply(null, arguments)
}

bytes_funcs.isdigit = function() {
    return isdigit.apply(null, arguments)
}

bytes_funcs.islower = function() {
    return islower.apply(null, arguments)
}

bytes_funcs.isspace = function() {
    return isspace.apply(null, arguments)
}

bytes_funcs.istitle = function() {
    return istitle.apply(null, arguments)
}

bytes_funcs.isupper = function() {
    return isupper.apply(null, arguments)
}

bytes_funcs.join = function() {
    return join.apply(_b_.bytes, arguments)
}

bytes_funcs.ljust = function() {
    return ljust.apply(bytes, arguments)
}

bytes_funcs.lower = function() {
    return lower.apply(_b_.bytes, arguments)
}

bytes_funcs.lstrip = function(self, cars) {
    var $ = $B.args('lstrip', 2, {self: null, cars: null},
                arguments, {cars: ws_cars})
    var self = $.self,
        cars = $.cars
    return strip.call(_b_.bytes, self, cars, 'l')
}

bytes_funcs.maketrans = function() {
    return maketrans.apply(_b_.bytes, arguments)
}

bytes_funcs.partition = function() {
    return partition.apply(_b_.bytes, arguments)
}

bytes_funcs.removeprefix = function() {
    return removeprefix.apply(null, arguments)
}

bytes_funcs.removesuffix = function() {
    return removesuffix.apply(null, arguments)
}

bytes_funcs.replace = function() {
    return replace.apply(_b_.bytes, arguments)
}

bytes_funcs.rfind = function() {
    return find.apply('rfind', arguments)
}

bytes_funcs.rindex = function() {
    var index = find.apply('rfind', arguments)
    if (index == -1) {
        $B.RAISE(_b_.ValueError, "subsection not found")
    }
    return index
}

bytes_funcs.rjust = function() {
    return rjust.apply(_b_.bytes, arguments)
}

bytes_funcs.rpartition = function() {
    return rpartition.apply(_b_.bytes, arguments)
}

bytes_funcs.rsplit = function() {
    return rsplit.apply(_b_.bytes, arguments)
}

bytes_funcs.rstrip = function() {
    var $ = $B.args('lstrip', 2, {self: null, cars: null},
                arguments, {cars: ws_cars})
    var self = $.self,
        cars = $.cars
    return strip.call(_b_.bytes, self, cars, 'r')
}

bytes_funcs.split = function() {
    return split.apply(_b_.bytes, arguments)
}

bytes_funcs.splitlines = function() {
    return splitlines.apply(_b_.bytes, arguments)
}

bytes_funcs.startswith = function(self) {
    return startswith.apply(_b_.bytes, arguments)
}

bytes_funcs.strip = function() {
    var $ = $B.args('lstrip', 2, {self: null, cars: null},
                arguments, {cars: ws_cars})
    var self = $.self,
        cars = $.cars
    var stripped_right = strip.call(_b_.bytes, self, cars, 'r')
    return strip.call(_b_.bytes, stripped_right, cars, 'l')
}

bytes_funcs.swapcase = function() {
    return swapcase.apply(_b_.bytes, arguments)
}

bytes_funcs.title = function() {
    return title.apply(_b_.bytes, arguments)
}

bytes_funcs.translate = function() {
    return translate.apply(_b_.bytes, arguments)
}

bytes_funcs.upper = function() {
    return upper.apply(null, arguments)
}

bytes_funcs.zfill = function() {
    return zfill.apply(_b_.bytes, arguments)
}

_b_.bytes.tp_methods = [
    "__sizeof__",
    "__getnewargs__", "__bytes__", "capitalize", "center", "count", "decode",
    "endswith", "expandtabs", "find", "hex", "index", "isalnum", "isalpha",
    "isascii", "isdigit", "islower", "isspace", "istitle", "isupper", "join",
    "ljust", "lower", "lstrip", "partition", "replace", "removeprefix",
    "removesuffix", "rfind", "rindex", "rjust", "rpartition", "rsplit",
    "rstrip", "split", "splitlines", "startswith", "strip", "swapcase",
    "title", "translate", "upper", "zfill"
]

_b_.bytes.classmethods = ["fromhex"]

_b_.bytes.staticmethods = ["maketrans"]

/* bytes end */


$B.set_func_names(bytes, "builtins")

$B.bytes_decode = _b_.bytes.tp_funcs.decode // used in py_string.js

})(__BRYTHON__);
