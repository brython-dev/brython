"use strict";
(function($B) {

var _b_ = $B.builtins,
    isinstance = $B.$isinstance

function check_not_tuple(self, attr) {
    if ($B.exact_type(self, tuple)) {
        throw $B.attr_error(attr, self)
    }
}

_b_.list[$B.FAST_ITER] = _b_.tuple[$B.FAST_ITER] = function(t, set_lineno, frame, lineno) {
    var obj = {ix: -1}
    return {
        [Symbol.iterator](){
            return this
        },
        next(){
            set_lineno(frame, lineno)
            obj.ix++
            // re-read t.length each step: a list can shrink during iteration
            // (del / pop in the loop body), so stop at the current length
            // instead of the one captured when iteration started.
            if (obj.ix >= t.length) {
                return {done: true, value: null}
            }
            var value = t[obj.ix]
            return {done: false, value}
        }
    }
}

function count(self) {
    var $ = $B.args("count", 2, {self: null, x: null}, arguments)
    var res = 0
    for (var _item of $.self) {
        if ($B.is_or_equals(_item, $.x)) {
            res++
        }
    }
    return res
}

function sq_repeat(self, other) {
    var cls = $B.is_list(self) ? _b_.list : _b_.tuple
    if ($B.$isinstance(other, [_b_.float, _b_.complex])) {
        $B.RAISE(_b_.TypeError, "'" + $B.class_name(other) +
                "' object cannot be interpreted as an integer")
    }
    try {
        other = $B.PyNumber_Index(other)
    } catch (err) {
        return _b_.NotImplemented
    }
    if (typeof other == 'number') {
        if (self.length == 0 || other < 0) {
            return cls.tp_new(cls)
        }
        if (self.length > $B.max_array_size / other) {
            $B.RAISE(_b_.OverflowError, `cannot fit ` +
                `'${$B.class_name(other)}' into an index-sized integer`)
        }
        var res = [],
            $temp = self.slice(),
            len = $temp.length
        for (var i = 0; i < other; i++) {
            for (var j = 0; j < len; j++) {
                res.push($temp[j])
            }
        }
        res[$B.OB_TYPE] = cls
        return res
    } else if ($B.is_big_int(other)) {
        $B.RAISE(_b_.OverflowError, `cannot fit ` +
        `'${$B.class_name(other)}' into an index-sized integer`)
    } else {
        return _b_.NotImplemented
    }
}

function index(self) {
    var missing = {},
        $ = $B.args("index", 4, {self: null, x: null, start: null, stop: null},
                arguments, {start: 0, stop: missing})
    var self = $.self,
        start = $.start,
        stop = $.stop
    if ($B.is_big_int(start)) {
        start = Number($B.int_value(start))
    }
    if (start < 0) {
        start = Math.max(0, start + self.length)
    }
    if (stop === missing) {
        stop = self.length
    } else {
        if ($B.is_big_int(stop)) {
            stop = Number($B.int_value(stop))
        }
        if (stop < 0) {
            stop = Math.min(self.length, stop + self.length)
        }
        stop = Math.min(stop, self.length)
    }
    for (var i = start; i < stop; i++) {
        if ($B.is_or_equals($.x, self[i])) {
            return i
        }
    }
    $B.RAISE(_b_.ValueError, _b_.repr($.x) + " is not in " +
        $B.class_name(self))
}

function mp_subscript(self, key) {
    var klass = $B.get_class(self)
    var factory = function(list_res) {
        list_res[$B.OB_TYPE] = klass
        return list_res
    }

    if ($B.$isinstance(key, _b_.slice)) {
        return _b_.list.$getitem_slice(self, key)
    }

    try {
        var int_key = $B.PyNumber_Index(key)
    } catch (err) {
        // named by the type that defines the method, not by a subclass or a
        // class that borrowed it
        $B.RAISE(_b_.TypeError, ($B.$isinstance(self, _b_.tuple) ? 'tuple' : 'list') +
            " indices must be integers or slices, not " + $B.class_name(key))
    }

    let items = self.valueOf(),
        pos = int_key
    if (int_key < 0) {
        pos = items.length + pos
    }
    if (pos >= 0 && pos < items.length) {
        return items[pos]
    }

    $B.RAISE(_b_.IndexError, $B.class_name(self) +
        " index out of range")
}

function sq_concat(self, other) {
    var cls = $B.$isinstance(self, tuple) ? tuple : list
    if (! $B.$isinstance(other, cls)) {
        return _b_.NotImplemented
    }
    var res = self.slice()
    for (const item of other) {
        res.push(item)
    }
    if (cls === tuple) {
        return tuple.$factory(res)
    } else {
        return $B.$list(res)
    }
}

function sq_contains(self) {
    var $ = $B.args("__contains__", 2, {self: null, item: null}, arguments)
    var self = $.self,
        item = $.item
    for (var _item of self) {
        if ($B.is_or_equals(_item, item)) {
            return true
        }
    }
    return false
}

function tp_richcompare(self, other, op) {
    var cls = $B.is_list(self) ? _b_.list : _b_.tuple
    if (! $B.$isinstance(other, cls)) {
        return _b_.NotImplemented
    }
    var res
    switch (op) {
        case '__eq__':
            res = eq(self, other)
            break
        case '__ne__':
            var test = eq(self, other)
            if (test === _b_.NotImplemented) {
                res = test
            } else {
                res = ! test
            }
            break
        case '__lt__':
            res = lt(self, other)
            break
        case '__le__':
            res = le(self, other)
            break
        case '__ge__':
            res = ge(self, other)
            break
        case '__gt__':
            res = gt(self, other)
            break
        default:
            return _b_.NotImplemented
            break
    }
    return res
}

var list = _b_.list

list.$match_sequence_pattern = true // for Pattern Matching (PEP 634)
list.$is_sequence = true

$B.list_delitem = function(self, arg) {
    if (isinstance(arg, _b_.int)) {
        let pos = arg
        if (arg < 0) {
            pos = self.length + pos
        }
        if (pos >= 0 && pos < self.length) {
            self.splice(pos, 1)
            return _b_.None
        }
        $B.RAISE(_b_.IndexError, $B.class_name(self) +
            " index out of range")
    }
    if (isinstance(arg, _b_.slice)) {
        // normalize like $getitem_slice does: the hand-rolled version got
        // every negative-step default wrong (start=len not len-1, stop=0
        // excludes index 0), so del L[::-1] left the first element behind
        // and del L[::-2] deleted the complement of the right elements
        var s = _b_.slice.$conv_for_seq(arg, self.length)
        var start = s.start,
            stop = s.stop,
            step = s.step
        let res = [],
            pos = 0
        if (step > 0) {
            if (stop > start) {
                for (let i = start; i < stop; i += step) {
                    if (self[i] !== undefined) {
                        res[pos++] = i
                    }
                }
            }
        } else {
            if (stop < start) {
                for (let i = start; i > stop; i += step) {
                    if (self[i] !== undefined) {
                        res[pos++] = i
                    }
                }
                res.reverse() // must be in ascending order
            }
        }
        // delete items from left to right
        let i = res.length
        while (i--) {
           self.splice(res[i], 1)
        }
        return _b_.None
    }

    if (_b_.hasattr(arg, "__int__") || _b_.hasattr(arg, "__index__")) {
       $B.list_delitem(self, _b_.int.$factory(arg))
       return _b_.None
    }

    $B.RAISE(_b_.TypeError, $B.class_name(self) +
        " indices must be integer, not " + $B.class_name(arg))
}


list.$getitem_slice = function(self, key) {
    // slicing a subclass returns a plain list or tuple
    var klass = $B.$isinstance(self, tuple) ? tuple : list
    // Find integer values for start, stop and step
    if(key.start === _b_.None && key.stop === _b_.None &&
            key.step === _b_.None){
        let res = self.slice()
        res[$B.OB_TYPE] = klass
        return res
    }
    let s = _b_.slice.$conv_for_seq(key, self.length)
    // Return the sliced list
    let res = [],
        items = self.valueOf(),
        pos = 0,
        start = s.start,
        stop = s.stop,
        step = s.step
    res[$B.OB_TYPE] = klass
    if (step > 0) {
        if (stop <= start) {
            return res
        }
        for (let i = start; i < stop; i += step) {
           res[pos++] = items[i]
        }
        return res
    } else {
        if (stop > start) {
            return res
        }
        for (let i = start; i > stop; i += step) {
           res[pos++] = items[i]
        }
        return res
    }
}

list.__hash__ = _b_.None

var list_iterator = $B.list_iterator

/* list_iterator start */
$B.list_iterator.tp_iter = function(self) {
    return self
}

$B.list_iterator.tp_iternext = function*(self){
    if (self.index < self.obj.length) {
        yield self.obj[self.index++]
    } else {
        // exhausted for good, whatever the list grows to
        self.index = Infinity
    }
}

// Used by $B.make_js_iterator: the same steps as tp_iternext, without a
// call to __next__ and a StopIteration for each of them
$B.list_iterator[$B.FAST_ITER] = function(self, set_lineno, frame, lineno) {
    return {
        [Symbol.iterator]() {
            return this
        },
        next() {
            set_lineno(frame, lineno)
            if (self.index < self.obj.length) {
                return {done: false, value: self.obj[self.index++]}
            }
            self.index = Infinity
            return {done: true, value: null}
        }
    }
}

var list_iterator_funcs = $B.list_iterator.tp_funcs = {}

list_iterator_funcs.__length_hint__ = function(self) {
    $B.meth_noargs("list_iterator.__length_hint__", arguments)
    return Math.max(0, self.obj.length - self.index)
}

list_iterator_funcs.__reduce__ = function(self) {
    $B.meth_noargs("list_iterator.__reduce__", arguments)
    return $B.fast_tuple([_b_.iter, $B.fast_tuple([list.$factory(self)]), 0])
}

list_iterator_funcs.__setstate__ = function(self, state) {
    // -1 is a position as well: the end
    var index = $B.clip_index(state, -1, self.obj.length)
    if (self.index !== Infinity) {
        self.index = index < 0 ? Infinity : index
    }
    return _b_.None
}

$B.list_iterator.tp_methods = ["__length_hint__", "__reduce__", "__setstate__"]

/* list_iterator end */

var eq = $B.list_eq = function(self, other) {
    if ($B.PYOBJ_MAP.has(other)) {
        other = $B.PYOBJ_MAP.get(other)
    }
    var cls = $B.$isinstance(self, list) ? list : tuple
    if (isinstance(other, cls)) {
       if (other.length == self.length) {
            for (var i = 0; i < self.length; i++) {
                if (! $B.is_or_equals(self[i], other[i])) {
                    return false
                }
            }
            return true
       }
       return false
    }
    // not the same class
    return _b_.NotImplemented
}

function ge(self, other) {
    // self >= other is the same as other <= self
    if (! isinstance(other, list)) {
        return _b_.NotImplemented
    }
    var res = le(other, self)
    if (res === _b_.NotImplemented) {
        return res
    }
    return res
}

function gt(self, other) {
    // self > other is the same as other < self
    if (! $B.$isinstance(other, list)) {
        return _b_.NotImplemented
    }
    var res = lt(other, self)
    if (res === _b_.NotImplemented) {
        return res
    }
    return res
}

function le(self, other) {
    // True if all items in self are <= than in other,
    // or if all are equal and len(self) <= len(other)
    if (! $B.$isinstance(other, [list, _b_.tuple])) {
        return _b_.NotImplemented
    }
    var i = 0
    // skip all items that compare equal
    while(i < self.length && i < other.length &&
            $B.is_or_equals(self[i], other[i])){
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
    return $B.rich_comp('__le__', self[i], other[i])
}

function lt(self, other) {
    // True if all items in self are lesser than in other,
    // or if all are equal and len(self) < len(other)
    if (! isinstance(other, [list, _b_.tuple])) {
        return _b_.NotImplemented
    }
    var i = 0
    // skip all items that compare equal
    while(i < self.length && i < other.length &&
            $B.is_or_equals(self[i], other[i])){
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
    return $B.rich_comp('__lt__', self[i], other[i])
}


function _repr(self) {
    // shared between list and tuple
    if ($B.repr.enter(self)) { // in py_utils.js
        return '[...]'
    }
    var _r = [],
        res

    for (var i = 0; i < self.length; i++) {
        _r.push(_b_.repr(self[i]))
    }

    if (isinstance(self, tuple)) {
        if (self.length == 1) {
            res = "(" + _r[0] + ",)"
        } else {
            res = "(" + _r.join(", ") + ")"
        }
    } else {
        res = "[" + _r.join(", ") + "]"
    }
    $B.repr.leave(self)
    return res
}

/* list_reverseiterator start */
$B.list_reverseiterator.tp_iter = function(self) {
    return self
}

$B.list_reverseiterator.tp_iternext = function*(self){
    if (self.counter >= 0) {
        var res = self.items[self.counter]
        self.counter--
        yield res
    }
}

var list_reverseiterator_funcs = $B.list_reverseiterator.tp_funcs = {}

list_reverseiterator_funcs.__length_hint__ = function(self) {
    $B.meth_noargs("list_reverseiterator.__length_hint__", arguments)
    var len = self.counter + 1
    return len <= self.items.length ? Math.max(0, len) : 0
}

list_reverseiterator_funcs.__reduce__ = function(self) {
    $B.meth_noargs("list_reverseiterator.__length_hint__", arguments)
    return $B.fast_tuple([_b_.iter,
        $B.fast_tuple([list.$factory(self).reverse()]), 0])
}

list_reverseiterator_funcs.__setstate__ = function(self, state) {
    self.counter = $B.clip_index(state, -1, self.items.length - 1)
    return _b_.None
}

$B.list_reverseiterator.tp_methods = ["__length_hint__", "__reduce__", "__setstate__"]

/* list_reverseiterator end */

// Set list key or slice
function set_list_slice(obj, start, stop, value) {
    var res = _b_.list.$factory(value)
    if (res.length > 16384) {
        // same argument-limit hazard as the bytearray slice-assign
        var tail = obj.slice(stop)
        obj.length = start
        for (var k = 0; k < res.length; k += 16384) {
            obj.push.apply(obj, res.slice(k, k + 16384))
        }
        for (var k = 0; k < tail.length; k += 16384) {
            obj.push.apply(obj, tail.slice(k, k + 16384))
        }
    } else {
        obj.splice.apply(obj, [start, stop - start].concat(res))
    }
}

function set_list_slice_step(obj, start, stop, step, value) {
    if (step == 1) {
        return set_list_slice(obj, start, stop, value)
    }

    if (step == 0) {
        $B.RAISE(_b_.ValueError, "slice step cannot be zero")
    }

    var repl = _b_.list.$factory(value),
        j = 0,
        test,
        nb = 0
    if (step > 0) {
        test = function(i) {
            return i < stop
        }
    } else {
        test = function(i) {
            return i > stop
        }
    }

    // Test if number of values in the specified slice is equal to the
    // length of the replacement sequence
    for (var i = start; test(i); i += step) {
        nb++
    }
    if (nb != repl.length) {
        $B.RAISE(_b_.ValueError,
            "attempt to assign sequence of size " + repl.length +
            " to extended slice of size " + nb)
    }

    for (var i = start; test(i); i += step) {
        obj[i] = repl[j]
        j++
    }
}

list.$setitem = function(self, arg, value) {
    // Used internally to avoid using $B.args
    if (typeof arg == "number" || isinstance(arg, _b_.int)) {
        var pos = $B.PyNumber_Index(arg)
        if (arg < 0) {
            pos = self.length + pos
        }
        if (pos >= 0 && pos < self.length) {
            self[pos] = value
        } else {
            $B.RAISE(_b_.IndexError, "list assignment index out of range")
        }
        return _b_.None
    }
    if (isinstance(arg, _b_.slice)) {
        var s = _b_.slice.$conv_for_seq(arg, self.length)
        if (arg.step === null) {
            set_list_slice(self, s.start, s.stop, value)
        } else {
            set_list_slice_step(self, s.start, s.stop, s.step, value)
        }
        return _b_.None
    }

    if (_b_.hasattr(arg, "__int__") || _b_.hasattr(arg, "__index__")) {
       list.mp_ass_subscript(self, _b_.int.$factory(arg), value)
       return _b_.None
    }

    $B.RAISE(_b_.TypeError, "list indices must be integer, not " +
        $B.class_name(arg))
}

function $elts_class(self) {
    // If all elements are of the same class, return it
    if (self.length == 0) {return null}
    var cl = $B.get_class(self[0]),
        i = self.length

    while (i--) {
        if ($B.get_class(self[i]) !== cl) {return false}
    }
    return cl
}

// function used for list literals
$B.$list = function(t) {
    t = t ?? []
    t[$B.OB_TYPE] = _b_.list
    return t
}

// constructor common to list and tuple (class is passed as "this")
var factory = function(obj) {
    var $ = $B.args(this.tp_name, 0, {}, arguments, null, 'args', 'kw')
    var args = $.args,
        kw = $.kw
    if (_b_.dict.mp_length(kw)) {
        $B.RAISE(_b_.TypeError,
            `${klass.tp_name}() takes no keyword arguments`
        )
    }
    var klass = this // list or tuple
    if (args.length == 0) {
        return $B.$list([])
    } else if (args.length > 1) {
        $B.RAISE(_b_.TypeError,
            `${this.tp_name} expected at most 1 argument, got ${args.length}`
        )
    }
    var obj = args[0]
    if (Array.isArray(obj) && (obj[$B.OB_TYPE] === list || 
            obj[$B.OB_TYPE] === tuple)) {
        // most simple case, not a subclass, which may define __iter__
        obj = obj.slice() // list(t) is not t
        obj[$B.OB_TYPE] = klass
        return obj
    }
    let res = Array.from($B.make_js_iterator(obj))
    res[$B.OB_TYPE] = klass
    return res
}

list.$factory = function() {
    return factory.apply(list, arguments)
}

list.$unpack = function(obj) {
    // Used for instances of ast.Starred, to generate a specific error message
    // if obj is not iterable
    try {
        return _b_.list.$factory(obj)
    } catch (err) {
        if (! $B.is_exc(err, [_b_.TypeError])) {
            // the iterable itself raised: report its exception, not the
            // StopIteration of the re-probe below
            throw err
        }
        try {
            var it = $B.$iter(obj)
            $B.$call($B.$getattr(it, "__next__"))
        } catch (err1) {
            if ($B.is_exc(err1, [_b_.TypeError])) {
                $B.RAISE(_b_.TypeError,
                    `Value after * must be an iterable, not ${$B.class_name(obj)}`)
            }
            throw err1
        }
        throw err
    }
}


/* list start */
_b_.list.tp_richcompare = function() {
    return tp_richcompare.apply(this, arguments)
}

_b_.list.sq_repeat = function() {
    return sq_repeat.apply(null, arguments)
}

_b_.list.mp_ass_subscript = function(self, key, value) {
    if (value === $B.NULL) {
        return $B.list_delitem(self, key)
    } else {
        return list.$setitem(self, key, value)
    }
}

_b_.list.tp_repr = function(self) {
    $B.builtins_repr_check(list, arguments) // in brython_builtins.js
    return _repr(self)
}

_b_.list.tp_hash = _b_.None

_b_.list.tp_iter = function(self) {
    var res = {
        [$B.OB_TYPE]: list_iterator,
        obj: self,
        index: 0
    }
    return res
}

_b_.list.tp_init = function(self) {
    var $ = $B.args('__init__', 1, {self: null}, arguments, null, 'args', 'kw')
    var self = $.self,
        args = $.args,
        kw = $.kw
    if (args.length > 1) {
        $B.RAISE(_b_.TypeError, 'expected at most 1 argument, got ' +
            args.length)
    }
    if (_b_.len(kw) > 0) {
        $B.RAISE(_b_.TypeError, 'list() takes no keyword arguments')
    }
    while (self.length > 0) {
        self.pop()
    }
    var arg = args[0]
    if (arg === undefined) {
        return _b_.None
    }
    var pos = 0
    var it = $B.make_js_iterator(arg)
    for (var item of it) {
        self[pos++] = item
    }
    return _b_.None
}

_b_.list.tp_new = function(cls, args, kw) {
    // ignores other arguments than the first
    if (cls === undefined) {
        $B.RAISE(_b_.TypeError, "list.__new__(): not enough arguments")
    }
    var res = []
    res[$B.OB_TYPE] = cls
    if ($B.instance_has_dict(cls)) {
        $B.init_dict(res)
    }
    return res
}

_b_.list.nb_inplace_add = function() {
    var $ = $B.args("__iadd__", 2, {self: null, x: null}, arguments)
    var x = list.$factory($.x)
    for (var i = 0; i < x.length; i++) {
        $.self.push(x[i])
    }
    return $.self
}

_b_.list.nb_inplace_multiply = function(self) {
    var $ = $B.args("__imul__", 2, {self: null, x: null}, arguments)
    var len = $.self.length,
        pos = len
    try {
        var x = $B.PyNumber_Index($.x)
    } catch (err) {
        $B.RAISE(_b_.TypeError, `can't multiply sequence by non-int` +
            ` of type '${$B.class_name($.x)}'`)
    }
    if (x == 0) {
        list.clear($.self)
        return $.self
    }
    for (var i = 1; i < x; i++) {
        for (var j = 0; j < len; j++) {
            $.self[pos++] = $.self[j]
        }
    }
    return $.self
}

_b_.list.mp_length = function(self) {
    return self.length
}

_b_.list.mp_subscript = function() {
    return mp_subscript.apply(null, arguments)
}

_b_.list.sq_concat = sq_concat

_b_.list.sq_contains = sq_contains

var list_funcs = _b_.list.tp_funcs = {}

list_funcs.__class_getitem__ = function(cls, items) {
    return $B.$class_getitem(cls, items)
}

list_funcs.__reversed__ = function(self) {
    $B.meth_noargs("list.__reversed__", arguments)
    return {
        [$B.OB_TYPE]: $B.list_reverseiterator,
        counter: self.length - 1,
        items: self
    }
}

list_funcs.__sizeof__ = function(self) {
    $B.meth_noargs("list.__sizeof__", arguments)
    return 40
}

list_funcs.append = function(self, x) {
    $B.check_nb_args_no_kw("list.append", 1, arguments, true)
    if (self[$B.JSOBJ]) {
        self[$B.JSOBJ].push($B.pyobj2jsobj(x))
        self.push($B.pyobj2jsobj(x))
    } else if (self.$is_js_array) {
        self.push($B.pyobj2jsobj(x))
    } else {
        self[self.length] = x
    }
    return _b_.None
}

list_funcs.clear = function(self) {
    $B.meth_noargs("list.clear", arguments)
    while (self.length) {
        self.pop()
    }
    return _b_.None
}

list_funcs.copy = function(self) {
    $B.meth_noargs("list.copy", arguments)
    // a list, whatever the class of self, as slicing gives
    return $B.$list(self.slice())
}

list_funcs.count = function() {
    return count.apply(null, arguments)
}

list_funcs.extend = function(self) {
    var $ = $B.args("extend", 2, {self: null, t: null}, arguments)
    var self = $.self,
        t = $.t
    for (var item of $B.make_js_iterator(t)) {
        self[self.length] = item
    }
    return _b_.None
}

list_funcs.index = function() {
    return index.apply(null, arguments)
}

list_funcs.insert = function(self) {
    var $ = $B.args("insert", 3, {self: null, i: null, item: null},
                arguments)
    if (self.$is_js_array) {
        $.self.splice($.i, 0, $B.pyobj2jsobj($.item))
    } else {
        $.self.splice($.i, 0, $.item)
    }
    return _b_.None
}

list_funcs.pop = function(self) {
    var missing = {}
    var $ = $B.args("pop", 2, {self: null, pos: null}, arguments,
                {pos: missing})
    var self = $.self,
        pos = $.pos
    check_not_tuple(self, "pop")
    if (pos === missing) {
        pos = self.length - 1
    }
    pos = $B.PyNumber_Index(pos)
    if (pos < 0) {
        pos += self.length
    }
    var res = self[pos]
    if (res === undefined) {
        $B.RAISE(_b_.IndexError, "pop index out of range")
    }
    self.splice(pos, 1)
    return res
}

list_funcs.remove = function(self) {
    var $ = $B.args("remove", 2, {self: null, x: null}, arguments)
    for (var i = 0, len = $.self.length; i < len; i++) {
        if ($B.is_or_equals($.self[i], $.x)) {
            $.self.splice(i, 1)
            return _b_.None
        }
    }
    $B.RAISE(_b_.ValueError, _b_.str.$factory($.x) + " is not in list")
}

list_funcs.reverse = function(self) {
    $B.meth_noargs("list.reverse", arguments)
    var _len = self.length - 1,
        i = parseInt(self.length / 2)
    while (i--) {
        var buf = self[i]
        self[i] = self[_len - i]
        self[_len - i] = buf
    }
    return _b_.None
}

list_funcs.sort = function(self) {
    var $ = $B.args("sort", 1, {self: null}, arguments, null, "args", "kw")
    if ($.args.length > 0) {
        $B.RAISE(_b_.TypeError, "sort() takes no positional arguments")
    }

    check_not_tuple(self, "sort")
    var func = _b_.None,
        reverse = false

    for (let [k, v] of $B.dict_key_values($.kw)) {
        if (k == "key") {
            func = v
        } else if (k == "reverse") {
            reverse = v
        } else {
            $B.RAISE(_b_.TypeError,
                `'${k}' is an invalid keyword argument for this function`
            )
        }
    }
    if (self.length == 0) {
        return _b_.None
    }

    self.$cl = $elts_class(self)
    var cmp = null

    function basic_cmp(a, b) {
        return $B.rich_comp("__lt__", a, b) ? -1:
               $B.rich_comp("__lt__", b, a) ? 1 : 0
    }

    function reverse_cmp(a, b) {
        return basic_cmp(b, a)
    }

    if (func === _b_.None && self.$cl === _b_.str) {
        if (reverse) {
            cmp = function(b, a) {return $B.$AlphabeticalCompare(a, b)}
        } else {
            cmp = function(a, b) {return $B.$AlphabeticalCompare(a, b)}
        }
    } else if (func === _b_.None && self.$cl === _b_.int) {
        if (reverse) {
            cmp = function(b, a) {return a - b}
        } else {
            cmp = function(a, b) {return a - b}
        }
    } else {
        cmp = reverse ?
                function(t1, t2) {
                    return basic_cmp(t2[0], t1[0])
                } :
                function(t1, t2) {
                    return basic_cmp(t1[0], t2[0])
                }
        if (func === _b_.None) {
            cmp = reverse ? reverse_cmp : basic_cmp
            self.sort(cmp)
        } else {
            var temp = [],
                saved = self.slice(),
                i = 0
            for (let item of self) {
                var x = $B.$call(func, item)
                temp.push([x, i])
                i++
            }
            temp.sort(cmp)
            for (let i = 0, len = temp.length; i < len; i++) {
                self[i] = saved[temp[i][1]]
            }
        }
        return self.$is_js_array ? self : _b_.None
    }
    $B.$TimSort(self, cmp)

    // Javascript libraries might use the return value
    return self.$is_js_array ? self : _b_.None
}

list_funcs.sort.__text_signature__ = "($self, /, *, key=None, reverse=False)"

_b_.list.tp_methods = [
    "__reversed__", "__sizeof__", "clear", "copy", "append", "insert",
    "extend", "pop", "remove", "index", "count", "reverse", "sort"
]

_b_.list.classmethods = ["__class_getitem__"]

/* list end */

$B.set_func_names(list, "builtins")

$B.list_getitem = _b_.list.mp_subscript

// Tuples
var tuple = _b_.tuple
tuple.$match_sequence_pattern = true
tuple.$is_sequence = true

/* tuple_iterator start */
$B.tuple_iterator.tp_iter = function(self) {
    return self
}

$B.tuple_iterator.tp_iternext = function*(self){
    if (self.index < self.obj.length) {
        yield self.obj[self.index++]
    } else {
        self.index = Infinity
    }
}

$B.tuple_iterator[$B.FAST_ITER] = $B.list_iterator[$B.FAST_ITER]

var tuple_iterator_funcs = $B.tuple_iterator.tp_funcs = {}

tuple_iterator_funcs.__length_hint__ = function(self) {
    $B.meth_noargs("tuple_iterator.__length_hint__", arguments)
    return Math.max(0, self.obj.length - self.index)
}

tuple_iterator_funcs.__reduce__ = function(self) {
    $B.meth_noargs("tuple_iterator.__reduce__", arguments)
    return $B.fast_tuple([_b_.iter, $B.fast_tuple([list.$factory(self)]), 0])
}

tuple_iterator_funcs.__setstate__ = function(self, state) {
    var index = $B.clip_index(state, 0, self.obj.length)
    if (self.index !== Infinity) {
        self.index = index
    }
    return _b_.None
}

$B.tuple_iterator.tp_methods = ["__length_hint__", "__reduce__", "__setstate__"]

/* tuple_iterator end */

tuple.$factory = function() {
    var obj = factory.apply(tuple, arguments)
    obj[$B.OB_TYPE] = tuple
    return obj
}

$B.fast_tuple = function(array) {
    array = array ?? []
    array[$B.OB_TYPE] = tuple
    return array
}

function c_mul(a, b) {
    var s = ((parseInt(a) * b) & 0xFFFFFFFF).toString(16)
    return parseInt(s.substr(0, s.length - 1), 16)
}

tuple.$getnewargs = function(self) {
    return $B.fast_tuple([$B.fast_tuple(self.slice())])
}

/* tuple start */
_b_.tuple.tp_richcompare = function() {
    return tp_richcompare.apply(this, arguments)
}


_b_.tuple.sq_repeat = function() {
    return sq_repeat.apply(null, arguments)
}

_b_.tuple.tp_repr = function(self) {
    $B.builtins_repr_check(tuple, arguments) // in brython_builtins.js
    return _repr(self)
}

_b_.tuple.tp_hash = function(self) {
  // http://nullege.com/codes/show/src%40p%40y%40pypy-HEAD%40pypy%40rlib%40test%40test_objectmodel.py/145/pypy.rlib.objectmodel._hash_float/python
  var x = 0x3456789
  for (var i = 0, len = self.length; i < len; i++) {
     var y = _b_.hash(self[i])
     if (typeof y == 'bigint') {
         // hash values above Number.MAX_SAFE_INTEGER are bigints (eg
         // hash(2 ** 60)); reduce to 32 bits before mixing with Number
         // arithmetic
         y = Number(BigInt.asIntN(32, y))
     }
     x = c_mul(1000003, x) ^ y & 0xFFFFFFFF
  }
  return x
}

_b_.tuple.tp_iter = function(self) {
    return {
        [$B.OB_TYPE]: $B.tuple_iterator,
        obj: self,
        index: 0
    }
}

_b_.tuple.tp_new = function(cls, args, kw) {
    if (cls === _b_.tuple) {
        $B.check_no_kw('tuple', kw)
    }
    var self = []
    self[$B.OB_TYPE] = cls
    if ($B.instance_has_dict(cls)) {
        $B.init_dict(self)
    }
    args = args ?? []
    if (args.length > 0) {
        if (args.length == 1) {
            for (var item of $B.make_js_iterator(args[0])) {
                self.push(item)
            }
        } else {
            $B.RAISE(_b_.TypeError, 'tuple expected at most 1 ' +
                `argument, got ${args.length}`)
        }
    }
    return self
}

_b_.tuple.mp_length = function(self) {
    return self.length
}

_b_.tuple.mp_subscript = function() {
    return mp_subscript.apply(null, arguments)
}

_b_.tuple.sq_concat = function() {
    return sq_concat.apply(null, arguments)
}

_b_.tuple.sq_contains = function() {
    return sq_contains.apply(null, arguments)
}

var tuple_funcs = _b_.tuple.tp_funcs = {}

tuple_funcs.__class_getitem__ = function(self) {
    return $B.$class_getitem.apply(null, arguments)
}

tuple_funcs.__getnewargs__ = function(self) {
    $B.meth_noargs("tuple.__getnewargs__", arguments)
    return tuple.$getnewargs(self)
}

tuple_funcs.count = function() {
    return count.apply(null, arguments)
}

tuple_funcs.index = function() {
    return index.apply(null, arguments)
}

_b_.tuple.tp_methods = ["__getnewargs__", "index", "count"]

_b_.tuple.classmethods = ["__class_getitem__"]

/* tuple end */

// set method names
$B.set_func_names(tuple, "builtins")

})(__BRYTHON__);
