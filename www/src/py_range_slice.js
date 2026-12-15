"use strict";
(function($B) {

var _b_ = $B.builtins,
    None = _b_.None,
    range = _b_.range

range.$match_sequence_pattern = true // for Pattern Matching (PEP 634)
range.$is_sequence = true

_b_.range[$B.FAST_ITER] = function(self, set_lineno, frame, lineno) {
    // start and step must share a type for `ix += step`: on a range that is not
    // $safe (a bound outside the safe-integer range) a bigint start with a
    // Number step throws "can't convert BigInt to number". stop is only used in
    // the comparison below, which accepts a mixed bigint/Number, so it is left
    // unconverted.
    var start, step
    if (self.$safe) {
        start = self.start
        step = self.step
    } else {
        start = $B.to_bigint(self.start)
        step = $B.to_bigint(self.step)
    }
    var obj = {ix: start}
    if (step > 0) {
        return {
            [Symbol.iterator](){
                return this
            },
            next(){
                set_lineno(frame, lineno)
                if (obj.ix >= self.stop) {
                    return {done: true, value: null}
                }
                var value = obj.ix
                obj.ix += step
                return {done: false, value: self.$safe ? value : _b_.int.$int_or_long(value)}
            }
        }
    } else {
        return {
            [Symbol.iterator](){
                return this
            },
            next(){
                set_lineno(frame, lineno)
                if (obj.ix <= self.stop) {
                    return {done: true, value: null}
                }
                var value = obj.ix
                obj.ix += step
                return {done: false, value: self.$safe ? value : _b_.int.$int_or_long(value)}
            }
        }
    }
}

function range_eq(self, other) {
    if ($B.$isinstance(other, range)) {
        var len = range.mp_length(self)
        if (! $B.rich_comp('__eq__', len, range.mp_length(other))) {
            return false
        }
        if (len == 0) {
            return true
        }
        if (! $B.rich_comp('__eq__', self.start, other.start)) {
            return false
        }
        if (len == 1) {
            return true
        }
        return $B.rich_comp('__eq__', self.step, other.step)
    }
    return false
}

function compute_item(r, i) {
    var len = range.mp_length(r)
    if (len == 0) {
        return r.start
    } else if (i > len) {
        return r.stop
    }
    return $B.rich_op('__add__', r.start, $B.rich_op('__mul__', r.step, i))
}

/* range_iterator start */
$B.range_iterator.tp_iter = function(self) {
    return self
}

$B.range_iterator.tp_iternext = function*(self){
    if (self.safe) {
        if (self.stop > self.start) {
            while (self.it < self.stop) {
                var res = self.it
                self.it += self.step
                yield res
            }
        } else {
            while (self.it > self.stop) {
                var res = self.it
                self.it += self.step
                yield res
            }
        }
    } else {
        if (self.stop > self.start) {
            while (self.it < self.stop) {
                var res = _b_.int.$int_or_long(self.it)
                self.it += self.step
                yield res
            }
        } else {
            while (self.it > self.stop) {
                var res = _b_.int.$int_or_long(self.it)
                self.it += self.step
                yield res
            }
        }
    }
}

// Used by $B.make_js_iterator: the same steps as tp_iternext, without a
// call to __next__ and a StopIteration for each of them
$B.range_iterator[$B.FAST_ITER] = function(self, set_lineno, frame, lineno) {
    var up = self.stop > self.start
    return {
        [Symbol.iterator]() {
            return this
        },
        next() {
            set_lineno(frame, lineno)
            if (up ? self.it < self.stop : self.it > self.stop) {
                var res = self.safe ? self.it : _b_.int.$int_or_long(self.it)
                self.it += self.step
                return {done: false, value: res}
            }
            return {done: true, value: null}
        }
    }
}

var range_iterator_funcs = $B.range_iterator.tp_funcs = {}

range_iterator_funcs.__length_hint__ = function(self) {
    $B.meth_noargs('range_iterator.__length_hint__', arguments)
    var len = _b_.range.mp_length(self.obj),
        done = (self.it - self.start) / self.step
    return typeof done == 'bigint' ?
        _b_.int.$int_or_long(BigInt(len) - done) : len - done
}

range_iterator_funcs.__reduce__ = function(self) {
    $B.meth_noargs('range_iterator.__reduce__', arguments)
    return $B.fast_tuple([_b_.iter, $B.fast_tuple([self.obj]), _b_.None])
}

range_iterator_funcs.__setstate__ = function(self, value) {
    // moves on from where the iterator stands
    var index = $B.clip_index($B.PyNumber_Index(value), 0,
        range_iterator_funcs.__length_hint__(self))
    self.it += typeof self.it == 'bigint' ?
        BigInt(index) * self.step : index * self.step
    return _b_.None
}

$B.range_iterator.tp_methods = ["__length_hint__", "__reduce__", "__setstate__"]

/* range_iterator end */

$B.set_func_names($B.range_iterator, "builtins")


/* range start */
_b_.range.tp_richcompare = function(self, other, op) {
    if (! $B.$isinstance(other, _b_.range)) {
        return _b_.NotImplemented
    }
    var res
    switch (op) {
        case '__eq__':
            res = range_eq(self, other)
            break
        case '__ne__':
            res = ! range_eq(self, other)
            break
        default:
            res = _b_.NotImplemented
            break
    }
    return res
}

_b_.range.tp_repr = function(self) {
    $B.builtins_repr_check(range, arguments) // in brython_builtins.js
    var res = "range(" + _b_.str.$factory(self.start) + ", " +
        _b_.str.$factory(self.stop)
    if (self.step != 1) {
        res += ", " + _b_.str.$factory(self.step)
    }
    return res + ")"
}

_b_.range.tp_hash = function(self) {
    var len = range.mp_length(self)
    if (len == 0) {
        return _b_.hash(_b_.tuple.$factory([0, None, None]))
    }
    if (len == 1) {
        return _b_.hash(_b_.tuple.$factory([1, self.start, None]))
    }
    return _b_.hash(_b_.tuple.$factory([len, self.start, self.step]))
}

_b_.range.tp_iter = function(self) {
    var start, stop, step
    if (self.$safe) {
        start = self.start
        stop = self.stop
        step = self.step
    } else {
        start = $B.to_bigint(self.start)
        stop = $B.to_bigint(self.stop)
        step = $B.to_bigint(self.step)
    }

    return {
        [$B.OB_TYPE]: $B.range_iterator,
        start,
        stop,
        step,
        safe: self.$safe,
        it: start,
        obj: self
    }
}

_b_.range.tp_new = function(cls, args, kw) {
    var [start, stop, step] = args
    var safe
    if (stop === undefined && step === undefined) {
        if (start == undefined) {
            $B.RAISE(_b_.TypeError, "range expected 1 arguments, got 0")
        }
        stop = $B.PyNumber_Index(start)
        safe = typeof stop === "number"
        return{
            [$B.OB_TYPE]: range,
            start: 0,
            stop: stop,
            step: 1,
            $is_range: true,
            $safe: safe
        }
    }
    if (step === undefined) {
        step = 1
    }
    start = $B.PyNumber_Index(start)
    stop = $B.PyNumber_Index(stop)
    step = $B.PyNumber_Index(step)
    if (step == 0) {
        $B.RAISE(_b_.ValueError, "range arg 3 must not be zero")
    }
    safe = (typeof start == "number" && typeof stop == "number" &&
        typeof step == "number")
    return {
        [$B.OB_TYPE]: cls,
        start: start,
        stop: stop,
        step: step,
        $is_range: true,
        $safe: safe
    }
}

_b_.range.nb_bool = function(self) {
    return self.start != self.end
}

_b_.range.mp_length = function(self) {
    var len,
        start = $B.to_bigint(self.start),
        stop = $B.to_bigint(self.stop),
        step = $B.to_bigint(self.step)
    if (self.step > 0) {
        if (self.start >= self.stop) {
            return 0
        }
        // len is 1+(self.stop-self.start-1)/self.step
        len = 1n + (stop - start - 1n) / step
    } else {
        if (self.stop >= self.start) {
            return 0
        }
        len = 1n + (start - stop - 1n) / - step
    }
    return _b_.int.$int_or_long(len)
}

_b_.range.mp_subscript = function(self, rank) {
    if ($B.$isinstance(rank, _b_.slice)) {
        var norm = _b_.slice.$conv_for_seq(rank, _b_.range.mp_length(self)),
            substep = $B.rich_op('__mul__', self.step, norm.step),
            substart = compute_item(self, norm.start),
            substop = compute_item(self, norm.stop)
        return _b_.range.tp_new(_b_.range, [substart, substop, substep])
    }
    try {
        rank = $B.PyNumber_Index(rank)
    } catch (err) {
        $B.RAISE(_b_.TypeError, "range indices must be integers " +
            `or slices, not ${$B.class_name(rank)}`)
    }
    if ($B.rich_comp('__gt__', 0, rank)) {
        rank = $B.rich_op('__add__', rank, range.mp_length(self))
    }
    var res = $B.rich_op('__add__', self.start, $B.rich_op('__mul__', rank, self.step))
    if(($B.rich_comp('__gt__', self.step, 0) &&
            ($B.rich_comp('__ge__', res, self.stop) ||
             $B.rich_comp('__gt__', self.start, res))) ||
            ($B.rich_comp('__gt__', 0, self.step) &&
                ($B.rich_comp('__ge__', self.stop, res) ||
                $B.rich_comp('__gt__', res, self.start)))){
            $B.RAISE(_b_.IndexError, "range object index out of range")
    }
    return res
}

_b_.range.sq_contains = function(self, other) {
    if (range.mp_length(self) == 0) {
        return false
    }
    try {
        other = $B.int_or_bool(other)
    } catch (err) {
        // If other is not an integer, test if it is equal to
        // one of the items in range
        try {
            range.tp_funcs.index(self, other)
            return true
        } catch (err) {
            return false
        }
    }
    var start = $B.to_bigint(self.start),
        stop = $B.to_bigint(self.stop),
        step = $B.to_bigint(self.step)
    other = $B.to_bigint(other)

    var sub = other - start,
        fl = sub / step,
        res = step * fl
    if (res == sub) {
        if (stop > start) {
            return other >= start && stop > other
        } else {
            return start >= other && other > stop
        }
    } else {
        return false
    }
}

var range_funcs = _b_.range.tp_funcs = {}

range_funcs.__reduce__ = function(self) {
    $B.meth_noargs('range.__reduce__', arguments)
    return $B.fast_tuple([_b_.range, $B.fast_tuple([self.start, self.stop, self.step])])
}

range_funcs.__reversed__ = function(self) {
    $B.meth_noargs('range.__reversed__', arguments)
    var n = $B.rich_op('__sub__', range.mp_length(self), 1)
    var start = $B.rich_op('__add__', self.start, $B.rich_op('__mul__', n,
        self.step))
    var stop = $B.rich_op('__sub__', self.start, self.step)
    var step = $B.rich_op('__mul__', -1, self.step)
    return $B.$call(range, start, stop, step)
}

range_funcs.count = function(self, ob) {
    if ($B.$isinstance(ob, [_b_.int, _b_.float, _b_.bool])) {
        return _b_.int.$factory(range.sq_contains(self, ob))
    } else {
        var nb = 0
        for (var item of $B.range_iterator.tp_iternext(range.tp_iter(self))) {
            if ($B.rich_comp("__eq__", ob, item)) {
                nb++
            }
        }
        return nb
    }
}

range_funcs.index = function(self) {
    var $ = $B.args("index", 2, {self: null, other: null}, arguments)
    var self = $.self,
        other = $.other
    try {
        other = $B.int_or_bool(other)
    } catch (err) {
        var nb = 0
        for (var item of $B.range_iterator.tp_iternext(range.tp_iter(self))) {
            if ($B.rich_comp("__eq__", other, item)) {
                return nb
            }
            nb++
        }
        $B.RAISE(_b_.ValueError, _b_.str.$factory(other) + " not in range")
    }
    var sub = $B.rich_op('__sub__', other, self.start),
        fl = $B.rich_op('__floordiv__', sub, self.step),
        res = $B.rich_op('__mul__', self.step, fl)
    if ($B.rich_comp('__eq__', res, sub)) {
        if(($B.rich_comp('__gt__', self.stop, self.start) &&
                $B.rich_comp('__ge__', other, self.start) &&
                $B.rich_comp('__gt__', self.stop, other)) ||
                ($B.rich_comp('__ge__', self.start, self.stop) &&
                $B.rich_comp('__ge__', self.start, other)
                && $B.rich_comp('__gt__', other, self.stop))){
            return fl
        } else {$B.RAISE(_b_.ValueError, _b_.str.$factory(other) +
            ' not in range')}
    } else {
        $B.RAISE(_b_.ValueError, _b_.str.$factory(other) +
            " not in range")
    }
}

_b_.range.tp_methods = ["__reversed__", "__reduce__", "count", "index"]

_b_.range.tp_members = [
    ["start", $B.TYPES.OBJECT_EX, "start", 1],
    ["stop", $B.TYPES.OBJECT_EX, "stop", 1],
    ["step", $B.TYPES.OBJECT_EX, "step", 1]
]

/* range end */

$B.set_func_names(range, "builtins")

// slice
var slice = _b_.slice

function slice_eq(self, other) {
    var conv1 = conv_slice(self),
        conv2 = conv_slice(other)
    return conv1[0] == conv2[0] &&
        conv1[1] == conv2[1] &&
        conv1[2] == conv2[2]
}

slice.tp_setattro = function(self, attr) {
    $B.RAISE_ATTRIBUTE_ERROR("readonly attribute", self, attr)
}

function conv_slice(self) {
    var attrs = ["start", "stop", "step"],
        res = []
    for (var i = 0; i < attrs.length; i++) {
        var val = self[attrs[i]]
        if (val === _b_.None) {
            res.push(val)
        } else {
            try {
                res.push($B.PyNumber_Index(val))
            } catch (err) {
                $B.RAISE(_b_.TypeError, "slice indices must be " +
                    "integers or None or have an __index__ method")
            }
        }
    }
    return res
}

slice.$conv_for_seq = function(self, len) {
    // Internal method, uses the integer len to set
    // start, stop, step to integers
    var [start, stop, step] = conv_slice(self)
    step = step === None ? 1 : step
    var step_is_neg = $B.rich_comp('__gt__', 0, step),
        len_1 = $B.rich_op('__sub__', len, 1)
    if (step == 0) {
        $B.RAISE(_b_.ValueError, 'slice step cannot be zero')
    }
    if (start === None) {
        start = step_is_neg ? len_1 : 0
    } else {
        if ($B.rich_comp('__gt__', 0, start)) {
            start = $B.rich_op('__add__', start, len)
            if ($B.rich_comp('__gt__', 0, start)) {
                start = step_is_neg ? -1 : 0
            }
        }
        if ($B.rich_comp('__ge__', start, len)) {
            start = step < 0 ? len_1 : len
        }
    }
    if (stop === None) {
        stop = step_is_neg ? -1 : len
    } else {
        if ($B.rich_comp('__gt__', 0, stop)) {
            stop = $B.rich_op('__add__', stop, len)
            if ($B.rich_comp('__gt__', 0, stop)) {
                stop = step_is_neg ? -1 : 0
            }
        }
        if ($B.rich_comp('__ge__', stop, len)) {
            stop = step_is_neg ? len_1 : len
        }
    }
    return {start, stop, step}
}

slice.$factory = function(start, stop, step) {
    var [args, kw] = $B.parse_args_kw('slice', arguments)
    var start,
        stop,
        step
    if (_b_.dict.mp_length(kw) > 0) {
        $B.RAISE(_b_.TypeError, 'slice() takes no keyword arguments')
    }
    switch (args.length) {
        case 0:
            $B.RAISE(_b_.TypeError,
                'slice expected at least 1 argument, got 0'
            )
        case 1:
            start = _b_.None
            stop = args[0]
            step = _b_.None
            break
        case 2:
            [start, stop] = args
            step = _b_.None
            break
        case 3:
            [start, stop, step] = args
            break
        default:
            $B.RAISE(_b_.TypeError,
                `slice expected at most 3 arguments, got ${args.length}`
            )
    }
    return slice.$fast_slice(start, stop, step ?? $B.NULL)
}

slice.$fast_slice = function(start, stop, step) {
    if (stop === $B.NULL && step === $B.NULL) {
        stop = start
        start = _b_.None
        step = _b_.None
    } else {
        step = step === $B.NULL ? _b_.None : step
    }

    var res = {
        [$B.OB_TYPE]: slice,
        start: start,
        stop: stop,
        step: step
    }
    return res
}

const _PyHASH_XXPRIME_1 = 11400714785074694791
const _PyHASH_XXPRIME_2 = 14029467366897019727
const _PyHASH_XXPRIME_5 = 2870177450012600261
const _PyHASH_XXROTATE = (x) => ((x << 31) | (x >> 33))  /* Rotate left 31 bits */

/* slice start */
_b_.slice.tp_richcompare = function(self, other, op) {
    if (! $B.$isinstance(other, _b_.slice)) {
        return _b_.NotImplemented
    }
    switch (op) {
        case '__eq__':
            return slice_eq(self, other)
        case '__ne__':
            return ! slice_eq(self, other)
        default:
            return _b_.NotImplemented
    }
}

_b_.slice.tp_repr = function(self) {
    $B.builtins_repr_check(slice, arguments) // in brython_builtins.js
    return "slice(" + _b_.repr(self.start) + ", " +
        _b_.repr(self.stop) + ", " + _b_.repr(self.step) + ")"
}

_b_.slice.tp_hash = function(self) {
    var acc = _PyHASH_XXPRIME_5

    function _PyHASH_SLICE_PART(v) {
        var lane = _b_.hash(v)
        if (lane == -1) {
            return -1
        }
        acc += lane * _PyHASH_XXPRIME_2
        acc = _PyHASH_XXROTATE(acc)
        acc *= _PyHASH_XXPRIME_1
    }
    _PyHASH_SLICE_PART(self.start)
    _PyHASH_SLICE_PART(self.stop)
    _PyHASH_SLICE_PART(self.step)
    if (acc == -1) {
        return 1546275796
    }
    return acc
}

_b_.slice.tp_new = function(cls, args, kw) {
    var [start, stop, step] = $B.unpack_args('slice', args,
        ['start', 'stop', 'step'], {stop: $B.NULL, step: $B.NULL})
    var res = slice.$fast_slice(start, stop, step)
    res[$B.OB_TYPE] = cls
    return res
}

var slice_funcs = _b_.slice.tp_funcs = {}

slice_funcs.__reduce__ = function(self) {
    $B.meth_noargs('slice.__reduce__', arguments)
    return $B.fast_tuple([$B.get_class(self),
        $B.fast_tuple([self.start, self.stop, self.step])])
}

slice_funcs.indices = function() {
    // This method takes a single integer argument length and computes
    // information about the slice that the slice object would describe if
    // applied to a sequence of length items. It returns a tuple of three
    // integers; respectively these are the start and stop indices and the
    // step or stride length of the slice. Missing or out-of-bounds indices
    // are handled in a manner consistent with regular slices.
    var $ = $B.args("indices", 2, {self: null, length: null}, arguments)
    var [start, stop, step] = conv_slice($.self),
        self = {start, stop, step}, // the indices, through __index__
        length = $.length
    var len = $B.PyNumber_Index(length)
    if (len < 0) {
        $B.RAISE(_b_.ValueError, "length should not be negative")
    }
    var _step = (self.step == _b_.None)? 1 : self.step,
        _start,
        _stop
    if (_step < 0) {
        _start = self.start
        _stop = self.stop
        _start = (_start == _b_.None)? len - 1 :
            (_start < 0)? _b_.max(-1, _start + len) : _b_.min(len - 1, self.start)
        _stop = (self.stop == _b_.None)? -1 :
            (_stop < 0)? _b_.max(-1, _stop + len) : _b_.min(len - 1, self.stop)
    } else {
        _start = (self.start == _b_.None) ? 0 : _b_.min(len, self.start)
        _stop = (self.stop == _b_.None)? len :_b_.min(len, self.stop)
        if (_start < 0) {
            _start = _b_.max(0, _start + len)
        }
        if (_stop < 0) {
            _stop = _b_.max(0, _stop + len)
        }
    }
    return _b_.tuple.$factory([_start, _stop, _step])
}

_b_.slice.tp_methods = ["indices", "__reduce__"]

_b_.slice.tp_members = [
    ["start", $B.TYPES.OBJECT, "start", 1],
    ["stop", $B.TYPES.OBJECT, "stop", 1],
    ["step", $B.TYPES.OBJECT, "step", 1]
]

/* slice end */

$B.set_func_names(slice, "builtins")

})(__BRYTHON__);
