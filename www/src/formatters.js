"use strict";
(function($B) {

/*
Formatters for strings and numeric types (int, float, complex)

For strings, support the 3 options:
- printf-style: '%.2f' %8.5
- 'format()' method: "The sum of {} + {} is {}".format(1, 2, 1+2)
- '__format__()' method, called by builtin function format(s, format_spec)

For numeric types, support format(obj, format_spec)
*/

var _b_ = $B.builtins

/*
Specification of the standard format specifier
https://docs.python.org/3/library/string.html#formatspec

format_spec:             [options][width_and_precision][type]
options:                 [[fill]align][sign]["z"]["#"]["0"]
fill:                    <any character>
align:                   "<" | ">" | "=" | "^"
sign:                    "+" | "-" | " "
width_and_precision:     [width_with_grouping][precision_with_grouping]
width_with_grouping:     [width][grouping]
precision_with_grouping: "." [precision][grouping] | "." grouping
width:                   digit+
precision:               digit+
grouping:                "," | "_"
type:                    "b" | "c" | "d" | "e" | "E" | "f" | "F" | "g"
                         | "G" | "n" | "o" | "s" | "x" | "X" | "%"
*/

const digits = '0123456789'
const aligns = '<>=^'
const types = "bcdeEfFgGnosxX%"

// Parser for "standard format specifier" above
function FormatSpec(str, obj, default_type, default_align) {
    this.str = str
    this.obj = obj
    this.pos = 0
    this.type = default_type
    this.align = default_align
}

FormatSpec.prototype.parse = function() {
    this.parse_options()
    this.parse_width_and_precision()
    this.parse_type()

    if (this.pos !== this.str.length) {
        $B.RAISE(_b_.ValueError,
            `Invalid format specifier '${this.str}' ` +
            `for object of type '${$B.class_name(this.obj)}'`
        )
    }
    this.validate()
}

FormatSpec.prototype.parse_options = function() {
    this.parse_fill_align()
    this.parse_sign()
    this.parse_z()
    this.parse_alternate()
    this.parse_zero()
}

FormatSpec.prototype.parse_fill_align = function() {
    let fill = this.str[this.pos]
    let align = this.str[this.pos + 1]
    if (aligns.includes(align)) {
        this.fill = fill
        this.align = align
        this.pos += 2
    } else if (aligns.includes(this.str[this.pos])) {
        this.fill = ' '
        this.align = this.str[this.pos]
        this.pos++
    }
}

FormatSpec.prototype.parse_sign = function() {
    let char = this.str[this.pos]
    if ('-+ '.includes(char)) {
        this.sign = char
        this.pos++
    }
}

FormatSpec.prototype.parse_z = function() {
    let char = this.str[this.pos]
    if (char == 'z') {
        this.z = true
        this.pos++
    }
}

FormatSpec.prototype.parse_alternate = function() {
    let char = this.str[this.pos]
    if (char == '#') {
        this.alternate = true
        this.pos++
    }
}

FormatSpec.prototype.parse_zero = function() {
    let char = this.str[this.pos]
    if (char == '0') {
        this.fill = '0'
        this.align = this.align ?? '='
        this.pos++
    }
}

FormatSpec.prototype.parse_width_and_precision = function() {
    this.parse_width_with_grouping()
    this.parse_precision_with_grouping()
}

FormatSpec.prototype.parse_width_with_grouping = function() {
    let pos = this.pos
    while (this.pos < this.str.length &&
            digits.includes(this.str[this.pos])) {
        this.pos++
    }
    if (this.pos > pos) {
        this.width = this.str.substring(pos, this.pos)
    }
    pos = this.pos
    let grouping = this.str[this.pos]
    if (',_'.includes(grouping)) {
        this.grouping = grouping
        this.pos++
    }
    if (this.grouping) {
        let next_grouping = this.str[this.pos]
        if (',_'.includes(next_grouping)) {
            if (next_grouping != this.grouping) {
                $B.RAISE(_b_.ValueError, `cannot specify both ',' and '_'`)
            }
        }
    }
}

FormatSpec.prototype.parse_precision_with_grouping = function() {
    if (this.str[this.pos] != '.') {
        return
    }
    this.pos++
    let pos = this.pos
    let consumed = 0
    while (this.pos < this.str.length &&
            digits.includes(this.str[this.pos])) {
        this.pos++
        consumed++
    }
    if (consumed) {
        this.precision = parseInt(this.str.substring(pos, this.pos))
    }
    let grouping = this.str[this.pos]
    if (',_'.includes(grouping)) {
        this.decimal_grouping = grouping
        consumed++
        this.pos++
    }
    if (consumed == 0) {
        $B.RAISE(_b_.ValueError, "Format specifier missing precision")
    }

    if (this.decimal_grouping) {
        let next_grouping = this.str[this.pos]
        if (',_'.includes(next_grouping)) {
            if (next_grouping != this.decimal_grouping) {
                $B.RAISE(_b_.ValueError, `cannot specify both ',' and '_'`)
            }
        }
    }
}

FormatSpec.prototype.parse_type = function() {
    let type = this.str[this.pos]
    if (types.includes(type)) {
        this.type = type
        this.pos++
    }
}

FormatSpec.prototype.validate = function() {
    // Check format validity for the specified type
    let type = this.type
    if (type) {
        for (let grouping of [this.grouping, this.decimal_grouping]) {
            if (grouping == ',') {
                if (! 'deEfFgG%'.includes(type)) {
                    $B.RAISE(_b_.ValueError,
                        `Cannot specify '${grouping}' with '${type}'.`
                    )
                }
            } else if (grouping == '_') {
                if (! 'deEfFgG%boxX'.includes(type)) {
                    $B.RAISE(_b_.ValueError,
                        `Cannot specify '${grouping}' with '${type}'.`
                    )
                }
            }
        }
        if (this.sign && type == 's') {
            $B.RAISE(_b_.ValueError,
                'Sign not allowed in string format specifier'
            )
        }
    }
}

$B.parse_format_spec = function(spec, obj) {
    let format_spec = new FormatSpec(spec, obj)
    format_spec.parse()
    return format_spec
}

// Apply width, fill and align options
// Returns an objet with attributes 'string' (the formatted result) and
// 'fill_left', the number of fills added left, used for float formatting
function format_width(s, fmt) {
    if (fmt.width === undefined) {
        return {string: s}
    }
    if (s.length >= fmt.width) {
        return {string: s}
    }
    let fill = fmt.fill || " ",
        align = fmt.align || "<",
        missing = fmt.width - s.length,
        fill_left = 0,
        fill_right = 0
    switch (align) {
        case "<":
            fill_right = missing
            break
        case ">":
            fill_left = missing
            break
        case "=":
            // the padding goes after the sign and the prefix of the base
            var lead = s.match(fmt.alternate ? /^[+\- ]?(0[xXoObB])?/ :
                /^[+\- ]?/)[0]
            return {
                string: lead + fill.repeat(missing) + s.substr(lead.length)
            }
        case "^":
            var left = parseInt(missing / 2)
            fill_left = left
            fill_right = missing - left
            break
    }
    let string = fill.repeat(fill_left) + s + fill.repeat(fill_right)
    return {
        string,
        fill_left
    }
}

var format_sign = function(val, flags) {
    switch (flags.sign) {
        case '+':
            // indicates that a sign should be used for both positive as well
            // as negative numbers
            return (val >= 0 || isNaN(val)) ? '+' : ''
        case '-':
            // indicates that a sign should be used only for negative numbers
            // (this is the default behavior)
            return ''
        case ' ':
            // indicates that a leading space should be used on positive
            // numbers, and a minus sign on negative numbers
            return (val >= 0 || isNaN(val)) ? ' ' : ''
    }

    if (flags.space) {
        if (val >= 0) {
            return " "
        }
    }

    return ''
}

function round_half(value) {
    let floor = Math.floor(value)
    let ceil = Math.ceil(value)
    if (floor == ceil) {
        return value
    }
    let decimal = value - floor
    if (decimal != 0 && decimal == ceil - value) {
        // exact halves
        let s = floor.toFixed(0)
        if ('02468'.includes(s[s.length - 1])) {
            return floor
        } else {
            return ceil
        }
    }
    return value
}

function to_decimal(number, precision) {
    /*
    Return the string represention of the number with the specified
    precision.
    The number is returned with digits, not as exponential.
    Used for format specifier with type 'f'
    */
    let neg = number < 0
    if (neg) {
        number = -number
    }
    let bin = number.toString(2)
    let [int, fract] = bin.split('.')
    int = BigInt('0b' + int)
    if (precision == 0 && fract && fract[0] == 1) {
        // If the fractional part of the binary representation starts with 1,
        // it means that the number is just between int and int + 1 if fract
        // is just 1, or closer to int + 1 if fract has more than 1 bit
        if (fract.length > 1) {
            // closer to int + 1 : round to int + 1
            int += 1n
        } else {
            // exactly between int and int + 1 : round to even
            if (int % 2n == 1) {
                int += 1n
            }
        }
    }
    let res = int + ''
    if (precision > 0 && fract !== undefined) {
        let pow = 10n ** BigInt(precision)
        let denom = 2n ** BigInt(fract.length)
        let fract10 = BigInt('0b' + fract) * pow
        let quot = fract10 / denom
        let rest = fract10 - quot * denom
        if (2n * rest > denom) {
            quot += 1n
        } else if (2n * rest == denom) {
            // round to even
            if (quot % 2n == 1) {
                quot += 1n
            }
        }
        if (quot) {
            let quot_length = (quot + '').length
            if (quot_length < precision) {
                quot = '0'.repeat(precision - quot_length) + quot
                quot_length = quot.length
            }
            res += '.' + quot
        } else {
            if (precision) {
                res += '.' + '0'.repeat(precision)
            }
        }
    } else if (precision > 0) {
        res += '.' + '0'.repeat(precision)
    }
    if (neg) {
        res = '-' + res
    }
    return res
}

function preformat(self, fmt) {
    var value = self.value

    if (fmt.type == "e" || fmt.type == "E") {
        let res
        if (fmt.precision == 0 && Math.abs(value) >= 1) {
            value = round_half(value)
        }

        res = value.toExponential(fmt.precision)

        if (res.includes('e')) {
            let exp = parseInt(res.substr(res.search("e") + 1))
            if (Math.abs(exp) < 10) {
                res = res.substr(0, res.length - 1) + "0" +
                    res.charAt(res.length - 1)
            }
        } else {
            res += 'e+00'
        }
        let [i, f] = res.split('e')
        if (fmt.alternate && ! i.includes('.')) {
            i += '.'
            res = [i, f].join('e')
        }
        res = fmt.type == "E" ? res.toUpperCase() : res
        res = fmt.sign == '+' && value !== 0 ? '+' + res : res
        return res
    }

    if ('fF'.includes(fmt.type)) {
        if (value == 0) {
            return '0.' + '0'.repeat(fmt.precision)
        }
        let res = to_decimal(value, fmt.precision)
        if (fmt.alternate && ! res.includes('.')) {
            res += '.'
        }
        if (fmt.sign && fmt.sign != '-' && ! res[0].startsWith('-')) {
            res = fmt.sign + res
        }
        return res
    }

    var res
    if (fmt.precision !== undefined) {
        let prec = fmt.precision
        if (prec == 0) {
            if (Math.abs(value) > 1) {
                value = round_half(value)
            }
            if ('fF'.includes(fmt.type)) {
                let res = $B.roundDownToFixed(value, 0)
                if (fmt.alternate && ! res.endsWith('.')) {
                    res += '.'
                }
                return res
            }
        }
        // apply float_round to a fake float with correct value
        res = $B.float_round({value}, prec).value + ''
        //res = to_decimal(value, prec)

        if (value < 0 && ! res.startsWith('-')) {
            // might happen eg if -0.001 is rounded to 0
            res = '-' + res
        }

        let pt_pos = res.indexOf(".")
        if(fmt.type !== undefined &&
                (fmt.type == "%" || fmt.type.toLowerCase() == "f")){
            if (pt_pos == -1) {
                if (fmt.alternate || fmt.precision > 0) {
                    res += '.'
                }
                res += "0".repeat(fmt.precision)
            } else {
                var missing = fmt.precision - res.length + pt_pos + 1
                if (missing > 0) {
                    res += "0".repeat(missing)
                }
            }
        } else if (fmt.type && fmt.type.toLowerCase() == "g") {
            let exp_fmt = preformat(self, {type: "e"}).split("e"),
                exp = parseInt(exp_fmt[1])
            let precision = fmt.precision
            if (precision == 0) {
                precision = 1
            }
            if (-4 <= exp && exp < precision) {
                res = preformat(self,
                        {type: "f", precision: precision - 1 - exp})
            } else {
                res = preformat(self,
                    {type: "e", precision: precision - 1})
            }
            let parts = res.split("e")
            if (fmt.alternate) {
                if (parts[0].search(/\./) == -1) {
                    parts[0] += '.'
                }
            } else {
                let signif = parts[0]
                if (signif.indexOf('.') > 0) {
                    while (signif.endsWith("0")) {
                        signif = signif.substr(0, signif.length - 1)
                    }
                }
                if (signif.endsWith(".")) {
                    signif = signif.substr(0, signif.length - 1)
                }
                parts[0] = signif
            }
            res = parts.join("e")
            if (fmt.type == "G") {
                res = res.toUpperCase()
            }
            return res
        } else if (fmt.type === undefined) {
            /*
            For float this is like 'g', except that when fixed-point notation
            is used to format the result, it always includes at least one
            digit past the decimal point, and that scientific notation is used
            from an exponent of the precision minus one.
            */
            let precision = Math.max(prec, 1),
                exp = parseInt(value.toExponential(precision - 1).split('e')[1])
            if (exp < -4 || exp >= precision - 1) {
                let [mantissa, exponent] = preformat(self,
                    {type: 'e', precision: precision - 1}).split('e')
                if (! fmt.alternate && mantissa.includes('.')) {
                    mantissa = mantissa.replace(/\.?0+$/, '')
                }
                res = mantissa + 'e' + exponent
            } else {
                res = preformat(self, {type: 'f', precision: precision - 1 - exp})
            }
        } else {
            let res1 = value.toExponential(fmt.precision - 1),
                exp = parseInt(res1.substr(res1.search("e") + 1))
            if (exp < -4 || exp >= fmt.precision - 1) {
                var elts = res1.split("e")
                // Remove trailing 0 from mantissa
                while (elts[0].endsWith("0")) {
                    elts[0] = elts[0].substr(0, elts[0].length - 1)
                }
                res = elts.join("e")
            }
        }
    } else {
        res = _b_.str.$factory(self)
    }

    if ((fmt.type === undefined && ! fmt.alternate) ||
            "gGn".indexOf(fmt.type) != -1) {
        // remove trailing 0 for non-exponential formats
        if (res.search("e") == -1) {
            while (res.charAt(res.length - 1) == "0") {
                res = res.substr(0, res.length - 1)
            }
        }
        if (res.charAt(res.length - 1) == ".") {
            if (fmt.type === undefined) {
                res += "0"
            } else {
                res = res.substr(0, res.length - 1)
            }
        }
    }

    if (fmt.sign !== undefined) {
        if ((fmt.sign == " " || fmt.sign == "+" ) && value > 0) {
            res = fmt.sign + res
        }
    }

    if (fmt.type == "%") {
        res += "%"
    }

    return res
}

function is_bytes_like(obj) {
    return $B.$isinstance(obj, [_b_.bytes, _b_.bytearray])
}

// String formatting
$B.printf_format = function(s, type, args) {
    // printf-style bytes or string formatting
    // s is a string
    // type is 'str' or 'bytes', the class of the original formatted object
    // args are the arguments passed to %
    var argpos = null,
        getitem
    if ($B.is_tuple(args)) {
        argpos = 0
    } else {
        getitem = $B.$getattr(args, "__getitem__", _b_.None)
    }
    var single_used = false // used if args is not a tuple

    function next_arg() {
        if (argpos === null ? single_used : argpos >= args.length) {
            $B.RAISE(_b_.TypeError, "not enough arguments for format string")
        }
        single_used = true
        return argpos === null ? args : args[argpos++]
    }

    function star_value(value) {
        if (! $B.is_int(value)) {
            $B.RAISE(_b_.TypeError, "* wants int")
        }
        return Number($B.int_value(value))
    }

    var kind = type == 'bytes' ? 'bytes' : 'string',
        ret = '', // return value
        nbph = 0, // number of placeholders
        pos = 0,  // position in s
        len = s.length
    while (pos < len) {
        var fmtpos = s.indexOf("%", pos)
        if (fmtpos < 0) {
            ret += s.substring(pos)
            break
        }
        ret += s.substring(pos, fmtpos)
        pos = fmtpos
        if (s[pos + 1] == '%') {
            ret += '%'
            pos += 2
        } else {
            nbph++
            if (nbph > 1) {
                // issue 2184
                if((! $B.is_tuple(args)) &&
                        ! is_mapping(args)){
                    $B.RAISE(_b_.TypeError,
                        "not enough arguments for format string")
                }
            }
            var fmt = parse_mod_format(s, type, pos)
            pos = fmt.end + 1
            if (fmt.padding == '*') {
                fmt.padding = star_value(next_arg())
                if (fmt.padding < 0) {
                    // same as flag "-"
                    fmt.left = true
                    fmt.pad_char = ' '
                    fmt.padding = -fmt.padding
                }
            }
            if (fmt.precision == '*') {
                fmt.precision = Math.max(0, star_value(next_arg()))
            }
            var func = char_mapping[fmt.conversion_type],
                value
            if (fmt.mapping_key !== undefined) {
                if (! getitem || getitem === _b_.None || $B.is_str(args) ||
                        (type == 'bytes' && is_bytes_like(args))) {
                    $B.RAISE(_b_.TypeError, "format requires a mapping")
                }
                value = $B.$call(getitem, type == 'bytes' ?
                    _b_.str.tp_funcs.encode(fmt.mapping_key, 'latin-1') :
                    fmt.mapping_key)
            } else {
                value = next_arg()
            }
            ret += func(value, fmt, type)
        }
    }

    if (argpos !== null) {
        if (args.length > argpos) {
            $B.RAISE(_b_.TypeError,
                `not all arguments converted during ${kind} formatting`)
        } else if (args.length < argpos) {
            $B.RAISE(_b_.TypeError,
                "not enough arguments for format string")
        }
    } else if (nbph == 0 && ($B.is_str(args) ||
            (type == 'bytes' && is_bytes_like(args)) ||
            $B.$getattr(args, '__getitem__', $B.NULL) === $B.NULL)) {
        // PyMapping_Check: any subscriptable object except str is a
        // "mapping" here, eg a list
        $B.RAISE(_b_.TypeError,
            `not all arguments converted during ${kind} formatting`)
    }
    return ret
}

// Add padding to the result of a printf-style conversion.
// For numbers, prefix is the sign and / or the base prefix such as "0x" ;
// padding with zeros is inserted between prefix and s
function format_padding(s, flags, prefix = '') {
    var missing = parseInt(flags.padding ?? 0, 10) - prefix.length -
        [...s].length
    if (missing <= 0) {
        return prefix + s
    }
    if (flags.left) {
        return prefix + s + ' '.repeat(missing)
    }
    return flags.pad_char === '0'
        ? prefix + '0'.repeat(missing) + s
        : ' '.repeat(missing) + prefix + s
}

// Sign of a printf-style conversion
function printf_sign(is_neg, flags) {
    return is_neg ? '-' : flags.sign ? '+' : flags.space ? ' ' : ''
}

function series_of_bytes(val, flags) {
    if ($B.get_class(val).$buffer_protocol) {
        var it = _b_.iter(val),
            ints = []
        while (true) {
            try {
                ints.push(_b_.next(it))
            } catch (err) {
                if ($B.is_exc(err, _b_.StopIteration)) {
                    var b = _b_.bytes.$factory(ints)
                    return text_format($B.bytes_decode(b, "latin-1"), flags)
                }
                throw err
            }
        }
    } else {
        try {
            var bytes_obj = $B.$getattr(val, "__bytes__")()
            return text_format($B.bytes_decode(bytes_obj, "latin-1"), flags)
        } catch (err) {
            if ($B.is_exc(err, _b_.AttributeError)) {
                $B.RAISE(_b_.TypeError, "%b does not accept '" +
                    $B.class_name(val) + "'")
            }
            throw err
        }
    }
}

var single_char_format = function(val, flags, type) {
    flags.pad_char = ' ' // even if 0 padding is defined, don't use it
    if (type == 'bytes') {
        if ($B.is_int(val)) {
            if ($B.is_big_int(val) || val < 0 || val > 255) {
                $B.RAISE(_b_.OverflowError, "%c arg not in range(256)")
            }
        } else if ($B.$isinstance(val, [_b_.bytes, _b_.bytearray])) {
            if (val.source.length > 1) {
                $B.RAISE(_b_.TypeError,
                    "%c requires an integer in range(256) or a single byte")
            }
            val = val.source[0]
        }
    } else {
        if ($B.is_str(val)) {
            if (_b_.str.mp_length(val) == 1) {
                return format_padding(val + '', flags)
            }
            $B.RAISE(_b_.TypeError, "%c requires int or char")
        } else if (! $B.is_int(val)) {
            $B.RAISE(_b_.TypeError, "%c requires int or char")
        }
        var code = $B.int_value(val)
        if (code < 0 || code >= 0x110000) {
            $B.RAISE(_b_.OverflowError, '%c arg not in range(0x110000)')
        }
    }
    return format_padding(_b_.chr(val), flags)
}

const max_precision = 2 ** 31 - 4,
      max_repeat = 2 ** 30 - 1

// Value of argument val of an integer conversion, as a bigint
function printf_integer(val, flags) {
    var type = flags.conversion_type
    if (! $B.is_int(val)) {
        var has = attr => $B.$getattr(val, attr, $B.NULL) !== $B.NULL
        if ('xXo'.includes(type)) {
            if (! has('__index__')) {
                $B.RAISE(_b_.TypeError, `%${type} format: an integer ` +
                    `is required, not ${$B.class_name(val)}`)
            }
            val = $B.PyNumber_Index(val)
        } else {
            if (! has('__int__') && ! has('__index__')) {
                $B.RAISE(_b_.TypeError, `%${type} format: a real number ` +
                    `is required, not ${$B.class_name(val)}`)
            }
            val = _b_.int.$factory(val)
        }
    }
    return $B.to_bigint(val)
}

// d, i, u, o, x, X
var num_format = function(val, flags) {
    val = printf_integer(val, flags)
    var type = flags.conversion_type,
        base = {o: 8, x: 16, X: 16}[type] ?? 10,
        s = (val < 0n ? -val : val).toString(base),
        prefix = printf_sign(val < 0n, flags)

    if (flags.precision !== undefined) {
        var precision = parseInt(flags.precision, 10)
        if (precision > max_precision || precision - s.length > max_repeat) {
            $B.RAISE(_b_.OverflowError, 'precision too large')
        }
        s = s.padStart(precision, '0')
    }
    if (type == 'X') {
        s = s.toUpperCase()
    }
    if (flags.alternate && base != 10) {
        prefix += '0' + type
    }
    return format_padding(s, flags, prefix)
}

// Formats that ignore the flag for padding with zeros. The precision is the
// maximum number of characters
function text_format(s, flags) {
    flags.pad_char = ' '
    if (flags.precision !== undefined) {
        s = [...s].slice(0, parseInt(flags.precision, 10)).join('')
    }
    return format_padding(s, flags)
}

var str_format = function(val, flags) {
    return text_format(_b_.str.$factory(val) + '', flags)
}

var repr_format = function(val, flags) {
    return text_format(_b_.repr(val) + '', flags)
}

var ascii_format = function(val, flags) {
    return text_format(_b_.ascii(val) + '', flags)
}

// Value of argument val of a float conversion, as a Javascript number
function printf_float(val, arg_type) {
    if (! $B.$isinstance(val, _b_.float)) {
        if (! $B.is_int(val) &&
                $B.$getattr(val, '__float__', $B.NULL) === $B.NULL &&
                $B.$getattr(val, '__index__', $B.NULL) === $B.NULL) {
            $B.RAISE(_b_.TypeError, (arg_type == 'bytes' ?
                'float argument required' : 'must be real number') +
                `, not ${$B.class_name(val)}`)
        }
        val = _b_.float.$factory(val)
    }
    return val.value
}

// Divide bigint n by 10 ** nb, rounding half to even
function drop_digits(n, nb) {
    if (nb <= 0) {
        return n * 10n ** BigInt(-nb)
    }
    var pow = 10n ** BigInt(nb),
        quot = n / pow,
        twice_rest = 2n * (n % pow)
    if (twice_rest > pow || (twice_rest == pow && quot % 2n == 1n)) {
        quot += 1n
    }
    return quot
}

// e, E, f, F, g, G
var float_format = function(val, flags, arg_type) {
    val = printf_float(val, arg_type)
    var type = flags.conversion_type.toLowerCase(),
        upper = type != flags.conversion_type,
        prefix = printf_sign(val < 0 || Object.is(val, -0), flags),
        precision = parseInt(flags.precision ?? 6, 10),
        strip_zeros = false,
        res

    if (precision > max_precision) {
        $B.RAISE(_b_.ValueError, 'precision too big')
    }

    if (! isFinite(val)) {
        res = isNaN(val) ? 'nan' : 'inf'
        return format_padding(upper ? res.toUpperCase() : res, flags, prefix)
    }

    // The absolute value of a float is exactly digits / 10 ** nb_dec :
    // in base 2 it is int.fract, ie N / 2 ** k where k = fract.length,
    // which is equal to N * 5 ** k / 10 ** k
    var [int, fract] = Math.abs(val).toString(2).split('.')
    fract = fract ?? ''
    var nb_dec = fract.length,
        digits = BigInt('0b' + int + fract) * 5n ** BigInt(nb_dec)

    // mantissa with precision + 1 digits, and exponent
    function scientific(precision) {
        if (digits == 0n) {
            return ['0'.repeat(precision + 1), 0]
        }
        var length = digits.toString().length,
            mant = drop_digits(digits, length - 1 - precision).toString(),
            exp = length - 1 - nb_dec
        if (mant.length > precision + 1) {
            // eg 9.99 rounded to 10.0
            mant = mant.substr(0, precision + 1)
            exp++
        }
        return [mant, exp]
    }

    if (type == 'g') {
        precision = Math.max(precision, 1)
        let exp = scientific(precision - 1)[1]
        if (-4 <= exp && exp < precision) {
            type = 'f'
            precision -= 1 + exp
        } else {
            type = 'e'
            precision -= 1
        }
        strip_zeros = ! flags.alternate
    }

    var int_part,
        exp_part = ''
    if (type == 'f') {
        res = drop_digits(digits, nb_dec - precision).toString()
        res = res.padStart(precision + 1, '0')
        int_part = res.substr(0, res.length - precision)
    } else {
        let [mant, exp] = scientific(precision)
        res = mant
        int_part = mant[0]
        exp_part = (upper ? 'E' : 'e') + (exp < 0 ? '-' : '+') +
            Math.abs(exp).toString().padStart(2, '0')
    }
    var fract_part = res.substr(int_part.length)
    if (strip_zeros) {
        fract_part = fract_part.replace(/0+$/, '')
    }
    if (fract_part || flags.alternate) {
        int_part += '.'
    }
    return format_padding(int_part + fract_part + exp_part, flags, prefix)
}

var roundDownToFixed = $B.roundDownToFixed = function(v, d) {
    if (d == 0 && v.toString().indexOf('e') > -1) {
        // with precision 0, never include "e"
        return BigInt(v).toString()
    }
    const mul = Math.pow(10, d)
    var is_neg = v < 0
    if (is_neg) {
        v = -v
    }
    var res_floor = (Math.floor(v * mul) / mul).toFixed(d),
        res_ceil = (Math.ceil(v * mul) / mul).toFixed(d),
        res
    if (v - res_floor == res_ceil - v) {
        // if two multiples are equally close, rounding is done toward
        // the even choice
        var last = res_floor[res_floor.length - 1]
        res = last.match(/[02468]/) ? res_floor : res_ceil
    } else {
        res = v - res_floor < res_ceil - v ? res_floor : res_ceil
    }
    return is_neg ? '-' + res : res
}

function is_mapping(obj) {
    return _b_.hasattr(obj, 'keys') && _b_.hasattr(obj, '__getitem__')
}


const conversion_flags = '#0- +',
      length_modifiers = 'hlL',
      conversion_types = 'diouxXeEfFgGcrsa'

function parse_mod_format(s, type, pos) {
    var flags = {pad_char: ' '},
        len = s.length,
        start_pos = pos,
        mo
    pos++
    while (pos < len) {
        var char = s[pos]
        if (char == '(') {
            var end = s.substr(pos).indexOf(')')
            if (end == -1) {
                $B.RAISE(_b_.ValueError, 'incomplete format key')
            } else {
                flags.mapping_key = s.substr(pos + 1, end - 1)
                pos += end + 1
            }
        } else if (conversion_flags.indexOf(char) > -1) {
            flags.conversion_flag = char
            if (char == '#') {
                flags.alternate = true
            } else if (char == '-') {
                flags.left = true
            } else if (char == '+') {
                flags.sign = '+'
            } else if (char == '0') {
                flags.pad_char = '0'
            } else if (char == ' ') {
                flags.space = true
            }
            pos++
        } else if (char == '*') {
            flags.padding = '*'
            pos++
        } else if (mo = /^\d+/.exec(s.substr(pos))) {
            flags.padding = mo[0]
            pos += mo[0].length
        } else if (char == '.') {
            pos++
            if (s[pos] == '*') {
                flags.precision = '*'
                pos++
            } else if (mo = /^\d+/.exec(s.substr(pos))) {
                flags.precision = mo[0]
                pos += mo[0].length
            } else {
                flags.precision = "0"
            }
        } else if (length_modifiers.indexOf(char) > -1) {
            flags.length_modifier = char
            pos++
        }else if((conversion_types.indexOf(char) > -1) ||
                (char == 'b' && type == 'bytes')){
            if (type == 'bytes') {
                if (char == 's') {
                    // for bytes, 's' is an alias for 'b'
                    char = 'b'
                } else if (char == 'r') {
                    char = 'a'
                }
            }
            flags.conversion_type = char
            flags.end = pos
            flags.string = s.substring(start_pos, pos + 1)
            if (flags.left && flags.pad_char == '0') {
                // conversion flag "-" overrides "0" if both are given
                flags.pad_char = ' '
            }
            return flags
        } else {
            $B.RAISE(_b_.ValueError, `invalid character in format: ${char}`)
        }
    }
    $B.RAISE(_b_.ValueError, 'invalid format')
}

var char_mapping = {
    "b": series_of_bytes,
    "s": str_format,
    "d": num_format,
    "i": num_format,
    "u": num_format,
    "o": num_format,
    "x": num_format,
    "X": num_format,
    "r": repr_format,
    "a": ascii_format,
    "e": float_format,
    "E": float_format,
    "f": float_format,
    "F": float_format,
    "g": float_format,
    "G": float_format,
    "c": single_char_format
}

$B.format_type = char_mapping

// Code for str.format()

$B.parse_format = function(fmt_string) {
    // Parse a "format string", as described in the Python documentation
    // Return a format object. For the format string
    //     a.x[z]!r:...
    // the object has attributes :
    // - name : "a"
    // - name_ext : [".x", "[z]"]
    // - conv : r
    // - spec : rest of string after :

    var elts = fmt_string.split(":"),
        name,
        conv,
        spec,
        name_ext = []
    if (elts.length == 1) {
        // No : in the string : it only contains a name
        name = fmt_string
    } else {
        // name is before the first ":"
        // spec (the format specification) is after
        name = elts[0]
        spec = elts.splice(1).join(":")
    }

    elts = name.split("!")
    if (elts.length > 1) {
        name = elts[0]
        conv = elts[1] // conversion flag
    }

    if (name !== undefined) {
        // "name' may be a subscription or attribute
        // Put these "extensions" in the list "name_ext"
        function name_repl(match) {
            name_ext.push(match)
            return ""
        }
        var name_ext_re = /\.[_a-zA-Z][_a-zA-Z0-9]*|\[[_a-zA-Z][_a-zA-Z0-9]*\]|\[[0-9]+\]/g
        name = name.replace(name_ext_re, name_repl)
    }

    return {name: name, name_ext: name_ext,
        conv: conv, spec: spec || "", string: fmt_string}
}

$B.split_format = function(s) {
    // Parse self to detect formatting instructions
    // Create a list "parts" made of sections of the string :
    // - elements of even rank are literal text
    // - elements of odd rank are "format objects", built from the
    //   format strings in self (of the form {...})
    var pos = 0,
        _len = s.length,
        car,
        text = "",
        parts = [],
        rank = 0
    while (pos < _len) {
        car = s.charAt(pos)
        if (car == "{" && s.charAt(pos + 1) == "{") {
            // replace {{ by literal {
            text += "{"
            pos += 2
        } else if (car == "}" && s.charAt(pos + 1) == "}") {
            // replace }} by literal }
            text += "}"
            pos += 2
        } else if (car == "{") {
            // Start of a format string

            // Store current literal text
            parts.push(text)

            // Search the end of the format string, ie the } closing the
            // opening {. Since the string can contain other pairs {} for
            // nested formatting, an integer nb is incremented for each { and
            // decremented for each } ; the end of the format string is
            // reached when nb == 0
            var end = pos + 1,
                nb = 1
            while (end < _len) {
                if (s.charAt(end) == "{") {nb++; end++} else if (s.charAt(end) == "}") {
                    nb--; end++
                    if (nb == 0) {
                        // End of format string
                        var fmt_string = s.substring(pos + 1, end - 1)

                        // Create a format object, by function parse_format
                        var fmt_obj = $B.parse_format(fmt_string)
                        fmt_obj.raw_name = fmt_obj.name
                        fmt_obj.raw_spec = fmt_obj.spec

                        // If no name is explicitely provided, use the rank
                        if (!fmt_obj.name) {
                            fmt_obj.name = rank + ""
                            rank++
                        }

                        if (fmt_obj.spec !== undefined) {
                            // "spec" may contain "nested replacement fields"
                            // Replace empty fields by the rank in positional
                            // arguments
                            function replace_nested(name, key) {
                                if (key == "") {
                                    // Use implicit rank
                                    return "{" + rank++ + "}"
                                }
                                return "{" + key + "}"
                            }
                            fmt_obj.spec = fmt_obj.spec.replace(/\{(.*?)\}/g,
                                replace_nested)
                        }

                        // Store format object in list "parts"
                        parts.push(fmt_obj)
                        text = ""
                        break
                    }
                } else {end++}
            }
            if (nb > 0) {
                $B.RAISE(_b_.ValueError, "wrong format " + s)
            }
            pos = end
        } else {
            text += car
            pos++
        }
    }
    if (text) {
        parts.push(text)
    }
    return parts
}

// code for str.format()
$B.str_format = function(_self, getitem, args, kw) {
    var parts = $B.split_format(_self)

    // Apply formatting to the values passed to format()
    var res = "",
        fmt

    for (let i = 0; i < parts.length; i++) {
        // Literal text is added unchanged
        if (typeof parts[i] == "string") {
            res += parts[i]
            continue
        }

        // Format objects
        fmt = parts[i]

        if (fmt.spec !== undefined) {
            // "spec" may contain "nested replacement fields"
            // In this case, evaluate them using the positional
            // or keyword arguments passed to format()
            function replace_nested(name, key) {
                if (/\d+/.exec(key)) {
                    // If key is numeric, search in positional
                    // arguments
                    return _b_.tuple.mp_subscript(args,
                        parseInt(key))
                } else {
                    // Else try in keyword arguments
                    return _b_.dict.mp_subscript(kw, key)
                }
            }
            fmt.spec = fmt.spec.replace(/\{(.*?)\}/g,
                replace_nested)
        }
        var value
        if (fmt.name.charAt(0).search(/\d/) > -1) {
            // Numerical reference : use positional arguments
            let pos = parseInt(fmt.name)
            value = $B.$getitem(args, pos)
        } else {
            // Use keyword arguments
            value = $B.$call(getitem, fmt.name)
        }
        // If name has extensions (attributes or subscriptions)
        for (var j = 0; j < fmt.name_ext.length; j++) {
            var ext = fmt.name_ext[j]
            if (ext.charAt(0) == ".") {
                // Attribute
                value = $B.$getattr(value, ext.substr(1))
            } else {
                // Subscription
                var key = ext.substr(1, ext.length - 2)
                // An index made of digits is transformed into an integer
                if (key.charAt(0).search(/\d/) > -1) {
                    key = parseInt(key)
                }
                value = $B.$call($B.$getattr(value, "__getitem__"), key)
            }
        }

        // If the conversion flag is set, first call a function to convert
        // the value
        if (fmt.conv == "a") {
            value = _b_.ascii(value)
        } else if (fmt.conv == "r") {
            value = _b_.repr(value)
        } else if (fmt.conv == "s") {
            value = _b_.str.$factory(value)
        }

        // Call attribute __format__ to perform the actual formatting
        if ($B.is_type(value)) {
            var format_func = $B.$getattr($B.get_class(value), '__format__')
            res += $B.$call(format_func, value, fmt.spec)
        } else {
            res += $B.$call($B.$getattr(value, "__format__"), fmt.spec)
        }
    }
    return $B.String(res)
}

// for str.__format__
$B.format_str = function(self, format_spec) {
    if (format_spec.length == 0) {
        return _b_.str.$factory(self)
    }

    var fmt = $B.parse_format_spec(format_spec, self)

    if (fmt.sign !== undefined) {
        $B.RAISE(_b_.ValueError,
            "Sign not allowed in string format specifier")
    }

    if (fmt.type && fmt.type != "s") {
        $B.RAISE(_b_.ValueError, "Unknown format code '" + fmt.type +
            "' for object of type 'str'")
    }

    if (fmt.precision) {
        self = self.substr(0, fmt.precision)
    }

    // For strings, alignment default to left, a 0 before the width included
    if (fmt.fill == '0' && fmt.align == '=' && ! /^.?[<>=^]/.test(format_spec)) {
        fmt.align = "<"
    }
    fmt.align = fmt.align || "<"

    return $B.String(format_width(self, fmt).string)
}

// int
$B.format_int = function(self, format_spec) {
    if (format_spec.length == 0) {
        return _b_.str.$factory(self)
    }

    let fmt = $B.parse_format_spec(format_spec, self)
    if (fmt.type && 'eEfFgG%'.indexOf(fmt.type) != -1) {
        // Call __format__ on float(self). nb_float, not fast_float: an int of
        // 2**53 or more is held as a BigInt, and fast_float wraps it without
        // converting, so the arithmetic inside float.__format__ raised
        // "Cannot convert a BigInt value to a number" for format(2 ** 53, '.2f').
        // nb_float is the int-to-float conversion, and it raises CPython's own
        // OverflowError for an int too large to be a float.
        return _b_.float.tp_funcs.__format__(_b_.int.nb_float(self), format_spec)
    }
    fmt.align = fmt.align || ">"

    if (fmt.type && 'bcdoxXn'.indexOf(fmt.type) == -1) {
        $B.RAISE(_b_.ValueError, "Unknown format code '" + fmt.type +
            "' for object of type 'int'")
    }

    var res, value = $B.int_value(self)
    switch (fmt.type) {
        case undefined:
        case "d":
            res = value.toString()
            break
        case "b":
            res = (value < 0 ? "-" : "") + (fmt.alternate ? "0b" : "") +
                (value < 0 ? -value : value).toString(2)
            break
        case "c":
            res = _b_.chr(value)
            break
        case "o":
            res = (value < 0 ? "-" : "") + (fmt.alternate ? "0o" : "") +
                (value < 0 ? -value : value).toString(8)
            break
        case "x":
            res = (value < 0 ? "-" : "") + (fmt.alternate ? "0x" : "") +
                (value < 0 ? -value : value).toString(16)
            break
        case "X":
            res = (value < 0 ? "-" : "") + (fmt.alternate ? "0X" : "") +
                (value < 0 ? -value : value).toString(16).toUpperCase()
            break
        case "n":
            return self // fix me
    }

    if (fmt.sign !== undefined) {
        if ((fmt.sign == " " || fmt.sign == "+" ) && value >= 0) {
            res = fmt.sign + res
        }
    }
    if (fmt.grouping) {
        // digits are grouped by 4 in bases 2, 8 and 16, after the sign and
        // the prefix
        var size = 'boxX'.includes(fmt.type) ? 4 : 3,
            lead = res.match(/^[-+ ]?(0[bBoOxX])?/)[0],
            rest = res.substr(lead.length),
            len = rest.length,
            nb = Math.ceil(rest.length / size),
            chunks = []
        for (var i = 0; i < nb; i++) {
            chunks.push(rest.substring(len - size * i - size, len - size * i))
        }
        chunks.reverse()
        res = lead + chunks.join(fmt.grouping)
    }
    return format_width(res, fmt).string
}


// Float formatting
$B.format_float = function(self, format_spec) {
    let fmt
    if ($B.is_str(format_spec)) {
        fmt = $B.parse_format_spec(format_spec, self)
    } else {
        // when called from function part() in $B.format_complex
        fmt = format_spec
    }

    if (fmt.type && 'eEfFgGn%'.indexOf(fmt.type) == -1) {
        $B.RAISE(_b_.ValueError, "Unknown format code '" + fmt.type +
            "' for object of type 'float'")
    }

    fmt.align = fmt.align || ">"

    if (fmt.precision === undefined && fmt.type !== undefined) {
        fmt.precision = 6
    }

    let value = self.value

    if (fmt.type == "%") {
        value *= 100
    }

    var special
    if (isNaN(value)) {
        special = "nan"
    } else if (value == Number.POSITIVE_INFINITY) {
        special = "inf"
    } else if (value == Number.NEGATIVE_INFINITY) {
        special = "-inf"
    }

    let pf
    if (special) {
        // in capitals for the capital types only, and followed by % for %
        pf = format_sign(value, fmt) +
            ("EFG".includes(fmt.type ?? "-") ? special.toUpperCase() : special) +
            (fmt.type == "%" ? "%" : "")
    } else {
        pf = preformat($B.fast_float(value), fmt)
    }

    if (Object.is(self.value, -0) && ! pf.startsWith('-')) {
        // Javascript toFixed and toExponential drop the sign of -0
        pf = '-' + pf
    }

    if (fmt.z && Object.is(parseFloat(pf), -0)) {
        // if 'z' option is set, remove minus sign for negative zero
        pf = pf.substr(1)
    }

    let sign = ''
    if ('+-'.includes(pf[0])) {
        sign = pf[0]
        pf = pf.substr(1)
    }

    let raw = pf.split('.'),
        _int = raw[0],
        fract = raw[1],
        nb_seps = 0,
        exp_pos,
        fract_end,
        fract_width

    let int_digits = _int

    if (fract && fmt.decimal_grouping) {
        // position of exponential mark 'e' or 'E'
        exp_pos = Math.max(fract.indexOf('e'), fract.indexOf('E'))
        if (exp_pos > -1) {
            // position of last char in fractional before e or E
            fract_end = exp_pos - 1
        } else {
            fract_end = fract.length - 1
        }
        // number of thousands separators in fractional part
        nb_seps += Math.floor(fract_end / 3)
        // length of fractional part including separators
        fract_width = fract.length + nb_seps
    }

    if (fmt.width && fmt.fill == '0' && fmt.align == '=' && fmt.grouping) {
        // the zeros for padding are taken into acount in grouping
        let N = fmt.width - fract_width - sign.length - 1 // target width
        while (Math.floor((_int.length - 1) / 3) + _int.length < N) {
            _int = '0' + _int
        }
        raw[0] = _int
        int_digits = _int
        pf = raw.join('.')
    }

    // add number of thousands separators in integer part
    if (fmt.grouping) {
        nb_seps += Math.floor((int_digits.length - 1) / 3)
    }

    let padded
    if (fmt.width) {
        let save_width = fmt.width
        // exclude separators and sign from width count
        fmt.width -= nb_seps + sign.length
        let padded = format_width(pf, fmt)
        pf = padded.string
        fmt.width = save_width
    }

    raw = pf.split('.')
    _int = raw[0]
    fract = raw[1]

    if (fmt.grouping) {
        // ignore leading padding chars for thousands separators
        let padding_left = padded
            ? padded.fill_left
            : _int.length - int_digits.length
        let len = int_digits.length,
            nb = Math.ceil(int_digits.length / 3),
            chunks = []
        for (var i = 0; i < nb; i++) {
            chunks.push(int_digits.substring(len - 3 * i - 3, len - 3 * i))
        }
        chunks.reverse()
        _int = _int.substr(0, padding_left) + chunks.join(fmt.grouping)
    }
    if (fract && fmt.decimal_grouping) {
        // add thousands separators to fractional part
        let chunks = []
        let grouped = fract.substr(0, fract_end + 1)
        for (let i = 0, len = fract_end; i <= len; i += 3) {
            chunks.push(grouped.substring(i, i + 3))
        }
        fract = chunks.join(fmt.decimal_grouping) + fract.substr(fract_end + 1)
    }
    _int = sign + _int
    if (fract !== undefined) {
        return [_int, fract].join(".")
    }
    return _int
}

// complex
$B.format_complex = function(self, format_spec) {
    if (format_spec.length == 0) {
        return _b_.str.$factory(self)
    }
    var fmt = new $B.parse_format_spec(format_spec, self),
        type = fmt.type

    if (type !== undefined && ! 'eEfFgGn'.includes(type)) {
        $B.RAISE(_b_.ValueError,
            `Unknown format code '${type}' for object of type 'complex'`)
    }
    if (fmt.precision > max_precision) {
        $B.RAISE(_b_.ValueError, 'precision too big')
    }
    if (fmt.fill == '0') {
        $B.RAISE(_b_.ValueError,
            "Zero padding is not allowed in complex format specifier")
    }
    if (fmt.align == '=') {
        $B.RAISE(_b_.ValueError,
             "'=' alignment flag is not allowed in complex format specifier")
    }
    // With no type, as repr writes it: no real part when it is +0, the whole
    // in parentheses otherwise
    var re = self.real.value,
        skip_re = type === undefined && re == 0 && Object.is(re, 0),
        add_parens = type === undefined && ! skip_re

    // Each part formatted as a float alone, its sign shown as asked, the
    // imaginary part's always; the width is the whole's
    function part(value, sign) {
        let part_fmt = {
            type: type == 'n' || (type === undefined &&
                fmt.precision !== undefined) ? 'g' : type,
            precision: fmt.precision,
            alternate: fmt.alternate,
            grouping: fmt.grouping,
            decimal_grouping: fmt.decimal_grouping,
            z: fmt.z
        }
        var res = $B.format_float(value, part_fmt)
        if (type === undefined && fmt.precision === undefined &&
                res.endsWith('.0')) {
            res = res.substr(0, res.length - 2)
        }
        return (sign == '+' || sign == ' ') && ! res.startsWith('-') ? sign + res : res
    }

    var res = (skip_re ? '' : part(self.real, fmt.sign)) +
        part(self.imag, skip_re ? fmt.sign : '+') + 'j'

    if (add_parens) {
        res = '(' + res + ')'
    }

    fmt.align = fmt.align || '>'
    return format_width(res, fmt).string
}

})(__BRYTHON__)