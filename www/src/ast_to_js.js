"use strict";
(function($B) {

var _b_ = $B.builtins

function ast_dump(tree, indent) {
    var attr,
        value
    indent = indent || 0
    if (tree === _b_.None) {
        // happens in dictionary keys for **kw
        return 'None'
    } else if (typeof tree == 'string') {
        return `'${tree}'`
    } else if (typeof tree == 'number') {
        return tree + ''
    } else if (tree.imaginary) {
        return tree.value + 'j'
    } else if (Array.isArray(tree)) {
        if (tree.length == 0) {
            return '[]'
        }
        res = '[\n'
        var items = []
        for (var x of tree) {
            try {
                items.push(ast_dump(x, indent + 1))
            } catch (err) {
                console.log('error', tree)
                console.log('for item', x)
                throw err
            }
        }
        res += items.join(',\n')
        return res + ']'
    } else if (tree.$name) {
        return tree.$name + '()'
    } else if (tree instanceof $B.ast.MatchSingleton) {
        return `MatchSingleton(value=${$B.AST.$convert(tree.value)})`
    } else if (tree instanceof $B.ast.Constant) {
        value = tree.value
        // For imaginary numbers, value is an object with
        // attribute "imaginary" set
        if (value.imaginary) {
            return `Constant(value=${_b_.repr(value.value)}j)`
        }
        return `Constant(value=${$B.AST.$convert(value)})`
    }
    var proto = Object.getPrototypeOf(tree).constructor
    var res = '  '.repeat(indent) + proto.$name + '('
    if ($B.ast_classes[proto.$name] === undefined) {
        console.log('no ast class', proto)
    }
    var attr_names = $B.ast_classes[proto.$name].split(','),
        attrs = []
    // remove trailing * in attribute names
    attr_names = attr_names.map(x => (x.endsWith('*') || x.endsWith('?')) ?
                                     x.substr(0, x.length - 1) : x)
    if ([$B.ast.Name].indexOf(proto) > -1) {
        for (attr of attr_names) {
            if (tree[attr] !== undefined) {
                attrs.push(`${attr}=${ast_dump(tree[attr])}`)
            }
        }
        return res + attrs.join(', ') + ')'
    }
    for (attr of attr_names) {
        if (tree[attr] !== undefined) {
            value = tree[attr]
            attrs.push(attr + '=' +
                ast_dump(tree[attr], indent + 1).trimStart())
        }
    }
    if (attrs.length > 0) {
        res += '\n'
        res += attrs.map(x => '  '.repeat(indent + 1) + x).join(',\n')
    }
    res  += ')'
    return res
}


function string_from_ast_value(value) {
    // remove escaped "'" in string value
    return value.replace(new RegExp("\\\\'", 'g'), "'")
}


function compiler_error(ast_obj, message, end) {
    prefix = ''
    var exc = $B.EXC(_b_.SyntaxError, message)
    exc.filename = state.filename
    var src = exc.filename == '<string>' ?
        undefined : $B.file_cache[exc.filename]
    if (src !== undefined) {
        var lines = src.split('\n'),
            line = lines[ast_obj.lineno - 1]
        exc.text = line
    } else {
        exc.text = _b_.None
    }
    exc.lineno = ast_obj.lineno
    exc.offset = ast_obj.col_offset + 1
    end = end || ast_obj
    exc.end_lineno = end.end_lineno
    exc.end_offset = end.end_col_offset + 1
    exc.args[1] = [exc.filename, exc.lineno, exc.offset, exc.text,
                   exc.end_lineno, exc.end_offset]
    exc.__traceback__ = $B.make_tb()
    throw exc
}

var uuid = Math.floor(Math.random() * 1000000)
function make_id() {
    uuid += 1
    return uuid
}

// The counter starts at random, so the same source compiles to a different
// text in every page or process. A tool that compiles ahead of time sets it
// before each file to get reproducible output. Returns the previous value.
$B.id_counter = function(n) {
    var was = uuid
    if (n !== undefined) {
        uuid = n
    }
    return was
}

function fast_id(obj) {
    // faster than calling _b_.id
    if (obj[$B.ID] !== undefined) {
        return obj[$B.ID]
    }
    return obj[$B.ID] = make_id()
}

function copy_position(target, origin) {
    target.lineno = origin.lineno
    target.col_offset = origin.col_offset
    target.end_lineno = origin.end_lineno
    target.end_col_offset = origin.end_col_offset
}

$B.copy_position = copy_position

function encode_position(lineno, end_lineno, col_offset, end_col_offset) {
    var res
    if (end_lineno == lineno) {
        res = `[${lineno},${col_offset},${end_col_offset - col_offset}]`
    } else {
        res = `[${lineno},${end_lineno},${col_offset},${end_col_offset}]`
    }
    return res
}

$B.decode_position = function(pos) {
    if (pos === undefined) {
        return pos
    }
    if (pos.length == 3) {
        return [pos[0], pos[0], pos[1], pos[1] + pos[2]]
    } else {
        return pos
    }
}

function get_source_from_position(scopes, ast_obj) {
    scopes.lines = scopes.lines ?? scopes.src.split('\n')
    var lines = scopes.lines,
        start_line = lines[ast_obj.lineno - 1],
        res
    if (start_line === undefined) {
        console.log('lines', lines)
        console.log('ast_obj', ast_obj)
    }
    if (ast_obj.end_lineno == ast_obj.lineno) {
        res = start_line.substring(ast_obj.col_offset, ast_obj.end_col_offset)
    } else {
        var res = start_line.substr(ast_obj.col_offset),
            line_num = ast_obj.lineno + 1
        while (line_num < ast_obj.end_lineno) {
            res += lines[line_num - 1].trimLeft()
            line_num++
        }
        res += lines[ast_obj.end_lineno - 1].substr(0, ast_obj.end_col_offset).trimLeft()
    }
    return res.replace(new RegExp("'", 'g'), "\\'")
}

function get_names(ast_obj) {
    // get all names used in ast object
    var res = new Set()
    if (ast_obj instanceof $B.ast.Name) {
        res.add(ast_obj)
    } else if (ast_obj instanceof $B.ast.Subscript) {
        for (var item of get_names(ast_obj.value)) {
            res.add(item)
        }
    }
    return res
}

function last_scope(scopes) {
    var ix = scopes.length - 1
    while (scopes[ix].parent) {
        ix--
    }
    return scopes[ix]
}

function Scope(name, type, ast) {
    this.name = name
    this.locals = new Set()
    this.globals = new Set()
    this.nonlocals = new Set()
    this.freevars = new Set()
    this.type = type
    this.ast = ast
}

function copy_scope(scope, ast, id) {
    // Create a new scope inside scope
    // Used for statements that create a block (If, While...) so that
    // bindings don't use the enclosing scope
    var new_scope = new Scope(scope.name, scope.type, ast)
    if (id !== undefined) {
        // passed by ast.For, used in ast.Break to set the flag to execute
        // the "else" clause or not
        new_scope.id = id
    }
    new_scope.parent = scope
    return new_scope
}

function qualified_scope_name(scopes, scope) {
    // Return the name of the locals object for a scope in scopes
    // scope defaults to the last item in scopes
    // If scope is not in scopes, add it at the end of scopes
    if (scope !== undefined && ! (scope instanceof Scope)) {
        console.log('bizarre', scope)
        throw Error('scope étrange')
    }
    var _scopes
    if (! scope) {
        _scopes = scopes.slice()
    } else {
        var ix = scopes.indexOf(scope)
        if (ix > -1) {
            _scopes = scopes.slice(0, ix + 1)
        } else {
            _scopes = scopes.concat(scope)
        }
    }
    var names = []
    for (var _scope of _scopes) {
        if (! _scope.parent) {
            names.push(_scope.name)
        }
    }
    return $B.scope_name(names.join('_'))
}

// A name turned into a Javascript identifier for generated code. The importer
// builds the same identifier to read a module back out of its wrapper, so the
// rule has to be one and not two.
$B.scope_name = function(name) {
    return name.replace(/[^\w$]/g, '_')
}

function show_flags(name, flag) {
    let res = []
    for (let key in $B.SYMBOL_FLAGS) {
        if (flag & $B.SYMBOL_FLAGS[key]) {
            res.push(key)
        }
    }
    console.log(name, res.join( ' | '))
}

function module_name(scopes) {
    var _scopes = scopes.slice()
    var names = []
    for (var _scope of _scopes) {
        if (! _scope.parent) {
            names.push(_scope.name)
        }
    }
    return names.join('.')
}

function make_scope_name(scopes, scope) {
    // Return the name of the locals object for a scope in scopes
    if (scope === builtins_scope) {
        return `_b_`
    }
    return 'locals_' + qualified_scope_name(scopes, scope)
}

function make_frame_name(scopes, scope) {
    return 'frame_' + qualified_scope_name(scopes, scope)
}

function make_globals_name(scopes) {
    // Name of the JS object that holds the global namespace.
    // This is normally the root scope's namespace object (at module level,
    // locals and globals are the same object), but code run by exec() or
    // eval() may have distinct globals and locals: the globals object is
    // then referenced by namespaces.global_name (cf. py_eval_exec.js).
    // Using the root locals object in that case gave functions defined in
    // exec() a global namespace that ignored the "globals" argument.
    var ns = scopes.namespaces
    if (ns && ns.exec_locals !== ns.exec_globals) {
        return ns.global_name
    }
    return make_scope_name(scopes, scopes[0])
}

function make_search_namespaces(scopes) {
    var namespaces = []
    var current = last_scope(scopes)
    for (var scope of scopes.slice().reverse()) {
        if (scope.parent || scope.type == 'class') {
            if (scope === current) {
                // a name read in the class body is searched in the class
                // namespace first (LOAD_NAME): __module__, __qualname__ and
                // __firstlineno__ are set there before the body runs
                namespaces.push(make_scope_name(scopes, scope))
            }
            continue
        } else if (scope.is_exec_scope) {
            namespaces.push('$B.exec_scope')
        }
        namespaces.push(make_scope_name(scopes, scope))
        var ns = scopes.namespaces
        if (scope.is_exec_scope && ns &&
                ns.exec_locals !== ns.exec_globals) {
            // exec()/eval() with distinct globals and locals: unbound names
            // must also be searched in the globals object, after locals
            namespaces.push(ns.global_name)
        }
    }
    namespaces.push('_b_')
    return namespaces
}

function mangle(scopes, scope, name) {
    if (name.startsWith === undefined) {
        console.log('name', name)
    }
    if (name.startsWith('__') && ! name.endsWith('__')) {
        var ix = scopes.indexOf(scope)
        while (ix >= 0) {
            if (scopes[ix].ast instanceof $B.ast.ClassDef) {
                var scope_name = scopes[ix].name
                while (scope_name.length > 0 && scope_name.startsWith('_')) {
                    scope_name = scope_name.substr(1)
                }
                if (scope_name.length == 0) {
                    // if class name is only made of _, don't mangle
                    return name
                }
                return '_' + scope_name + name
            }
            ix--
        }
    }
    return name
}

function reference(scopes, scope, name) {
    return make_scope_name(scopes, scope) + '.' + mangle(scopes, scope, name)
}

function get_binding_scope(name, scopes) {
    var scope = $B.last(scopes),
        up_scope = last_scope(scopes)
    name = mangle(scopes, up_scope, name)
    if (up_scope.globals && up_scope.globals.has(name)) {
        scope = scopes[0]
    } else if (up_scope.nonlocals.has(name)) {
        for (var i = scopes.indexOf(up_scope) - 1; i >= 0; i--) {
            if (scopes[i].parent) {
                // ignore "sub-scopes" for if / for / with etc.
                continue
            }
            let block = scopes.symtable.table.blocks.get(fast_id(scopes[i].ast))
            if (block && Object.hasOwn(block.symbols, name)) {
                return [name, scopes[i], up_scope]
            }
        }
    }
    return [name, scope, up_scope]
}

function get_enclosing_scope(scopes, start) {
    // scope for name resolution: first scope above current scope that is not
    // a class
    let enclosing_scope = start ?? last_scope(scopes)
    let ix = scopes.indexOf(enclosing_scope)
    while (enclosing_scope.type == 'class') {
        enclosing_scope = scopes[--ix]
    }
    return enclosing_scope
}

function bind(name, scopes) {
    var [name, scope, up_scope] = get_binding_scope(name, scopes)
    if (up_scope.globals && up_scope.globals.has(name)) {
        scope = scopes[0]
    } else if (up_scope.nonlocals.has(name)) {
        for (var i = scopes.indexOf(up_scope) - 1; i >= 0; i--) {
            if(scopes[i].locals.has(name) ||
                    (scopes[i].maybe_locals && scopes[i].maybe_locals.has(name))){
                return scopes[i]
            }
        }
    }
    scope.locals.add(name)
    var up_scope = last_scope(scopes)
    if (up_scope.type == 'class' || up_scope !== scope) {
        up_scope.maybe_locals = up_scope.maybe_locals ?? new Set()
        up_scope.maybe_locals.add(name)
    }
    return scope
}

var SF = $B.SYMBOL_FLAGS // in brython_builtins.js

function name_reference(name, scopes, ast_obj) {
    var scope = name_scope(name, scopes)
    return make_ref(name, scopes, scope, ast_obj)
}

function make_ref(name, scopes, scope, ast_obj) {
    var test = false // name == 'record' && scopes[scopes.length - 1].name == "g"
    if (test) {
        console.log('make ref', name, scopes.slice(), scope)
    }
    if (scope.found) {
        var res = reference(scopes, scope.found, name)
        if (test) {
            console.log('res', res)
        }
        return res
    } else {
        var inum = add_to_positions(scopes, ast_obj)
        if (scope.resolve == 'all') {
            var scope_names = make_search_namespaces(scopes)
            return `$B.resolve_in_scopes('${name}', ${inum})`
        } else if (scope.resolve == 'local') {
            return `$B.resolve_local('${name}', ${inum})`
        } else if (scope.resolve == 'global') {
            return `$B.resolve_global('${name}', _frame_obj, ${inum})`
        } else if (Array.isArray(scope.resolve)) {
            return `$B.resolve_in_scopes('${name}', ${inum})`
        } else if (scope.resolve == 'own_class_name') {
            if (scopes.eval_annotation) {
                return `$B.resolve_global('${name}', _frame_obj, ${inum})`
            }
            return `$B.own_class_name('${name}', ${inum})`
        }
    }
}

function local_scope(name, scope) {
    // Search name in locals of scope, and of its parents if
    // scope is a "subscope"
    var s = scope
    while (true) {
        if (s.locals.has(name)) {
            return {found: true, scope: s}
        }
        if (! s.parent) {
            return {found: false}
        }
        s = s.parent
    }
}

function name_scope(name, scopes) {
    // return the scope where name is bound, or undefined
    var test = false // name == 'Literal' // && scopes[scopes.length - 1].name == "g"
    if (test) {
        console.log('name scope', name, scopes.slice())
        //alert()
    }
    var flags,
        block
    if (scopes.length == 0) {
        // case of Expression
        return {found: false, resolve: 'all'}
    }
    var scope = $B.last(scopes),
        up_scope = last_scope(scopes)
    name = mangle(scopes, scope, name)

    // Use symtable to detect if the name is local to the block
    if (up_scope.ast === undefined) {
        console.log('no ast', scope)
    }
    block = scopes.symtable.table.blocks.get(fast_id(up_scope.ast))
    if (block === undefined) {
        console.log('no block', scope, scope.ast, 'id', fast_id(up_scope.ast))
        console.log('scopes', scopes.slice())
        console.log('symtable', scopes.symtable)
    }
    if (test) {
        console.log('block symbols', block.symbols)
    }
    var flags = $B.str_dict_get(block.symbols, name)
    if (flags === $B.NULL) {
        console.log('name', name, 'not in symbols of block', block)
        console.log('symtables', scopes.symtable)
        console.log('scopes', scopes.slice())
        return {found: false, resolve: 'all'}
    }
    let __scope = (flags >> SF.SCOPE_OFF) & SF.SCOPE_MASK,
        is_local = [SF.LOCAL, SF.CELL].indexOf(__scope) > -1
    if (test) {
        console.log('block', block, 'is local', is_local, '__scope', __scope)
        console.log('flags', flags, 'scopeoff', SF.SCOPE_OFF, 'scope mask', SF.SCOPE_MASK)
    }
    if (up_scope.ast instanceof $B.ast.ClassDef && name == up_scope.name) {
        return {found: false, resolve: 'own_class_name'}
    }
    if (test) {
        console.log('is local ???', is_local, 'scope', scope)
    }
    if (is_local) {
        // name is local (symtable) but may not have yet been bound in scope
        // If scope is a "subscope", look in its parents
        var l_scope = local_scope(name, scope)
        if (test) {
            console.log('l_scope', l_scope)
        }
        if (! l_scope.found) {
            if (block.type == SF.TYPE_CLASS) {
                // In class definition, unbound local variables are looked up
                // in the global namespace (Language Reference 4.2.2)
                scope.needs_frames = true
                if (scope.maybe_locals && scope.maybe_locals.has(name)) {
                    return {found: false, resolve: 'local'}
                }
                return {found: false, resolve: 'global'}
            } else if (block.type == SF.TYPE_MODULE) {
                scope.needs_frames = true
                return {found: false, resolve: 'global'}
            }
            return {found: false, resolve: 'local'}
        } else {
            return {found: l_scope.scope}
        }
    } else if (up_scope.globals.has(name)) {
        var global_scope = scopes[0]
        if (global_scope.locals.has(name)) {
            return {found: global_scope}
        }
        scope.needs_frames = true
        return {found: false, resolve: 'global'}
    } else if (up_scope.nonlocals.has(name)) {
        // Search name in the surrounding scopes, using symtable
        if (test) {
            console.log(name, 'is nonlocal !!!')
        }
        for (let i = scopes.length - 2; i >= 0; i--) {
            block = scopes.symtable.table.blocks.get(fast_id(scopes[i].ast))
            if (block) {
                var fl = $B.str_dict_get(block.symbols, name)
                if (fl !== $B.NULL) {
                    var local_to_block =
                            [SF.LOCAL, SF.CELL].indexOf((fl >> SF.SCOPE_OFF) & SF.SCOPE_MASK) > -1
                    if (! local_to_block) {
                        continue
                    }
                    return {found: scopes[i]}
                }
            }
        }
    }

    if (scope.has_import_star) {
        if (! is_local) {
            scope.needs_frames = true
        }
        return {found: false, resolve: is_local ? 'all' : 'global'}
    }
    for (let i = scopes.length - 2; i >= 0; i--) {
        block = undefined
        if (scopes[i].ast) {
            block = scopes.symtable.table.blocks.get(fast_id(scopes[i].ast))
        }
        if (scopes[i].globals.has(name)) {
            scope.needs_frames = true
            return {found: false, resolve: 'global'}
        }
        if (scopes[i].locals.has(name) && scopes[i].type != 'class') {
            if (test) {
                console.log('found in locals of', scopes[i])
            }
            return {found: scopes[i]} // reference(scopes, scopes[i], name)
        } else if (block && $B.str_dict_contains(block.symbols, name)) {
            flags = $B.str_dict_get(block.symbols, name)
            let __scope = (flags >> SF.SCOPE_OFF) & SF.SCOPE_MASK
            if ([SF.LOCAL, SF.CELL].indexOf(__scope) > -1) {
                /* name is local to a surrounding scope but not yet bound
                Example :
                    i = 5
                    def foo():
                        def bar():
                            return i
                        res = []
                        for i in range(5):
                            res.append(bar())
                        return res

                    x = foo()
                    assert x == [0, 1, 2, 3, 4]

                The "i" in bar() is local to foo, but not bound. It is bound
                at module level. The translation must be "resolve('id')", *not*
                "locals_<module_id>.i"
                */
                return {found: false, resolve: 'all'}
            }
        }
        if (scopes[i].has_import_star) {
            return {found: false, resolve: 'all'}
        }
    }
    if (builtins_scope.locals.has(name)) {
        return {found: builtins_scope}
    }

    var scope_names = make_search_namespaces(scopes)
    return {found: false, resolve: scope_names}
}

function resolve_in_namespace(name, ns) {
    if (ns.$proxy) {
        // namespace is a proxy around the locals argument of exec()
        return ns[name] === undefined ? {found: false} :
                            {found: true, value: ns[name]}
    }
    if ($B.exact_type(ns, $B.module)) {
        var res = $B.module.tp_getattro(ns, name)
        if (res !== $B.NULL) {
            return {found: true, value: res}
        } else {
            return {found: false}
        }
    }
    if (! ns.hasOwnProperty) {
        if (ns[name] !== undefined) {
            return {found: true, value: ns[name]}
        }
    } else if (ns.hasOwnProperty(name)) {
        return {found: true, value: ns[name]}
    }
    return {found: false}
}

$B.resolve = function(name) {
    var checked = new Set(),
        current_globals,
        frame_obj = $B.frame_obj,
        frame

    while (frame_obj !== null) {
        frame = frame_obj.frame
        if (current_globals === undefined) {
            current_globals = frame[3]
        } else if (frame[3] !== current_globals) {
            let v = resolve_in_namespace(name, current_globals)
            if (v.found) {
                return v.value
            }
            checked.add(current_globals)
            current_globals = frame[3]
        }
        let v = resolve_in_namespace(name, frame[1])
        if (v.found) {
            return v.value
        }
        frame_obj = frame_obj.prev
    }
    if (! checked.has(frame[3])) {
        var v = resolve_in_namespace(name, frame[3])
        if (v.found) {
            return v.value
        }
    }
    if (builtins_scope.locals.has(name)) {
        return _b_[name]
    }
    throw $B.name_error(name)
}

$B.resolve_local = function(name, inum) {
    // Translation of a reference to "name" when symtable reports that "name"
    // is local, but it has not been bound in scope locals
    if ($B.frame_obj !== null) {

        var frame = $B.frame_obj.frame
        if (frame[1].hasOwnProperty) {
            if (frame[1].hasOwnProperty(name)) {
                return frame[1][name]
            }
        } else {
            var value = frame[1][name]
            if (value !== undefined) {
                return value
            }
        }
    }
    var exc = $B.EXC(_b_.UnboundLocalError, `cannot access local variable ` +
              `'${name}' where it is not associated with a value`)
    exc.name = name
    $B.set_inum(inum)
    throw exc
}

function search_in_exec_frame(name, frame) {
    let test = false // name == 'ValueError'
    if (test) {
        console.log('search in exec frame', frame)
    }
    let res
    let locals = frame[1],
        globals = frame[3]
    if (locals[$B.LOCALS_PROXY]) {
        res = locals[name]
    } else {
        res = _b_.dict.tp_funcs.get(locals, name, $B.NULL)
    }
    if (res !== $B.NULL) {
        return res
    } else {
        try {
            res = $B.$getitem(globals, name)
        } catch(err) {
            let builtins
            try {
                builtins = _b_.dict.$getitem(globals, '__builtins__')
            } catch(err) {
                $B.RAISE_IF_NOT(err, _b_.KeyError)
                builtins = _b_.__builtins__
            }
            if (builtins === _b_.__builtins__) {
                res = _b_[name]
                if (res !== undefined) {
                    return res
                }
                throw $B.name_error(name)
           } else {
                try {
                    res = _b_.dict.$getitem(builtins, name)
                } catch(err) {
                    $B.RAISE_IF_NOT(err, _b_.KeyError)
                    throw $B.name_error(name)
                }
            }
        }
    }
    return res
}

$B.resolve_enclosing = function(name) {
    let test = false // name == "__annotate__"
    let frame_obj = $B.frame_obj
    if (frame_obj !== null) {
        let frame = frame_obj.frame
        if (frame.is_exec_top) {
            let res = search_in_exec_frame(name, frame)
            if (test) {
                console.log('res in exec frame', res)
            }
            return res
        }
        while (true) {
            if (test) {
                console.log('search', name, 'in frame', frame)
            }
            if (frame === _b_) {
                return Object.hasOwn(frame, name) ? frame[name] : $B.NULL
            } else if (Object.hasOwn(frame[1], name)) {
                return frame[1][name]
            } else if (frame.is_exec_top) {
                return search_in_exec_frame(name, frame)
            } else if (frame.enclosing) {
                frame = frame.enclosing
            } else {
                break
            }
        }
    }
    if (test) {
        console.log(name, 'not found', frame_obj)
    }
    return $B.NULL
}

$B.resolve_in_scopes = function(name, inum) {
    var test = false // name == 'a'
    let res = $B.resolve_enclosing(name)
    if (res === $B.NULL) {
        let exc = $B.name_error(name)
        $B.set_inum(inum)
        throw exc
    }
    return res
}

$B.RSL = function(name, inum) {
    // version used to resolve a Name object at local level.
    var test = false // name == 'xjq'
    if (test) {
        console.log('resolve', name)
    }
    let frame_obj = $B.frame_obj
    if (frame_obj === null) {
        throw Error('frame obj is null')
    }
    let locals = frame_obj.frame[1]
    if (locals.hasOwnProperty(name)) {
        return locals[name]
    }
    let exc = $B.EXC(_b_.UnboundLocalError,
        `cannot access local variable '${name}' ` +
        `where it is not associated with a value`
    )
    $B.set_inum(exc, inum)
    throw exc
}

$B.RS = function(name, ns, inum) {
    // version used to resolve a Name object at module level. Search in
    // namespace and in _b_
    var test = false // name == 'a'
    if (test) {
        console.log('resolve', name, 'in namespace', ns, 'or _b_')
    }
    if (ns === $B.exec_scope) {
        var exec_top,
            frame_obj = $B.frame_obj,
            frame
        while (frame_obj !== null) {
            frame = frame_obj.frame
            if (frame.is_exec_top) {
                exec_top = frame
                break
            }
            frame_obj = frame_obj.prev
        }
        if (exec_top) {
            for (var ns1 of [exec_top[1], exec_top[3]]) {
                let v = resolve_in_namespace(name, ns1)
                if (v.found) {
                    if (test) {
                        console.log(v.value)
                    }
                    return v.value
                }
            }
        }
    } else {
        let v = resolve_in_namespace(name, ns)
        if (v.found) {
            if (test) {
                console.log('in namespace', ns, v.value)
            }
            return v.value
        }
    }
    if (Object.hasOwn(_b_, name)) {
        return _b_[name]
    }
    var exc = $B.name_error(name)
    $B.set_inum(inum)
    throw exc
}

$B.resolve_global = function(name, frame_obj, inum) {
    // Resolve in globals or builtins
    while (frame_obj !== null) {
        var frame = frame_obj.frame,
            v = resolve_in_namespace(name, frame[3])
        if (v.found) {
            return v.value
        }
        if (frame.is_exec_top) {
            break
        }
        frame_obj = frame_obj.prev
    }
    if (builtins_scope.locals.has(name)) {
        return _b_[name]
    }
    $B.set_inum(inum)
    throw $B.name_error(name)
}

function incr_loop(scopes) {
    // increment loop counter
    let scope = last_scope(scopes)
    scope.$loops = scope.$loops ?? 0
    scope.$loops++
}

function decr_loop(scopes) {
    // decrement loop counter
    let scope = last_scope(scopes)
    if (! scope.$loops) {
        console.log(Error().stack)
        throw Error('no loop')
    }
    scope.$loops--
}

$B.own_class_name = function(name, inum) {
    $B.set_inum(inum)
    throw $B.name_error(name)
}

var $operators = $B.op2method.subset("all") // in brython_builtins.js

var opname2opsign = {}
for (var key in $operators) {
    opname2opsign[$operators[key]] = key
}

// Map operator class names to dunder method names
var opclass2dunder = {}

for (var op_type of $B.op_types) { // in py_ast.js
    for (var operator in op_type) {
        opclass2dunder[op_type[operator]] = '__' + $operators[operator] + '__'
    }
}

opclass2dunder['UAdd'] = '__pos__'
opclass2dunder['USub'] = '__neg__'
opclass2dunder['Invert'] = '__invert__'

var exclude_from_builtins = [
    "__doc__", "__loader__",  "__name__",  "__package__",  "__spec__"
]

var builtins_scope = new Scope("__builtins__")
for (var name in $B.builtins) {
    if (! exclude_from_builtins.includes(name)) {
        builtins_scope.locals.add(name)
    }
}

function mark_parents(node) {
    if (node.body && node.body instanceof Array) {
        for (let child of node.body) {
            child.$parent = node
            mark_parents(child)
        }
    } else if (node.handlers) {
        // handlers in try block
        var p = {$parent: node, 'type': 'except_handler'}
        for (let child of node.handlers) {
            child.$parent = p
            mark_parents(child)
        }
    }
}

var prefix = '',
    tab = '  '

function indent(n) {
    n = n ?? 1
    prefix += tab.repeat(n)
}
function dedent(n) {
    n = n ?? 1
    prefix = prefix.substr(n * tab.length)
}

// A loop compiled while browser.timer.set_loop_timeout() is set counts its
// turns, and every 100 asks $B.loop_timeout_check() whether it has run too
// long, with the timeout it was compiled with
function loop_turns(id) {
    return $B.loop_timeout ? prefix + `var turns_${id} = 0\n` : ''
}

function loop_check(id) {
    return $B.loop_timeout ?
        prefix + `if (++turns_${id} % 100 == 0) {` +
            `$B.loop_timeout_check(${$B.loop_timeout})}\n` :
        ''
}

function add_body(body, scopes) {
    let res = ''
    let js
    for (var item of body) {
        js = $B.js_from_ast(item, scopes)
        if (js.length > 0) {
            res += js + '\n'
        }
    }
    return res.trimRight()
}

function extract_docstring(ast_obj, scopes) {
    /*
    Extract docstring from ast_obj body.
    Used for modules, classes and functions.
    The result is a Javascript "template string" to preserve multi-line
    docstrings.
    */
    var js = '_b_.None' // default
    if(ast_obj.body.length &&
            ast_obj.body[0] instanceof $B.ast.Expr &&
            ast_obj.body[0].value instanceof $B.ast.Constant){
        // docstring
        var value = ast_obj.body[0].value.value
        if (typeof value == 'string') {
            js = ast_obj.body[0].value.to_js(scopes)
            ast_obj.body.shift()
        }
    }
    return js
}

function init_comprehension(comp, scopes) {
    if (comp.type == 'genexpr') {
        return init_genexpr(comp, scopes)
    }
    // Code common to comprehensions
    return prefix + `var next_func_${comp.id} = $B.make_js_iterator(expr, frame, ${comp.ast.lineno})\n`
}

function init_genexpr(comp, scopes) {
    let varnames = Object.keys(comp.varnames || {}).map(x => `'${x}'`).join(', ')
    let js = prefix + `let ${comp.locals_name} = {},\n` +
           prefix + tab + tab + `locals = ${comp.locals_name}\n` +
           prefix + `locals['.0'] = _b_.iter(expr)\n` +
           prefix + `let frame = ["<${comp.type.toLowerCase()}>", ${comp.locals_name}, ` +
               `${JSON.stringify(comp.module_name)}, ${comp.globals_name}]\n` +
           (comp.as_iterator ? prefix + `frame.ob_type = $B.frame\n` :
                               prefix + `frame.$has_generators = true\n`) +
           prefix + `let ${comp.frame_name} = frame\n` +
           prefix + `frame.__file__ = ${JSON.stringify(scopes.filename)}\n` +
           prefix + `frame.$lineno = ${comp.ast.lineno}\n` +
           prefix + `$B.make_f_code(frame, [${varnames}])\n` +
           prefix + `frame.$f_trace = _b_.None\n` +
           prefix + `var _frame_obj = $B.frame_obj\n`
     return js
}

function make_comp(scopes, consumed) {
    // Code common to list / set / dict comprehensions, and to a generator
    // expression a builtin consumes at once, built as the list or the set
    // comprehension it reads as (consumed)
    var plen = prefix.length
    var kind = consumed ?? (this instanceof $B.ast.ListComp ? 'list' :
                            this instanceof $B.ast.SetComp ? 'set' : 'dict')
    var id = make_id(),
        type = this.constructor.$name,
        symtable_block = scopes.symtable.table.blocks.get(fast_id(this)),
        varnames = Object.keys($B.dict_as_jsobj(symtable_block.symbols)).map(x => `"${x}"`)

    var first_for = this.generators[0],
        // outmost expression is evaluated in enclosing scope
        outmost_expr = $B.js_from_ast(first_for.iter, scopes),
        nb_paren = 1

    var comp = {ast:this, id, type, varnames,
                module_name: scopes[0].name,
                locals_name: make_scope_name(scopes),
                globals_name: make_globals_name(scopes)}

    indent()
    if (prefix.length > plen + tab.length) {
        console.warn('JS indentation issue')
    }
    var js = init_comprehension(comp, scopes)

    if (kind == 'list') {
        js += prefix + `var result_${id} = $B.$list([])\n`
    } else if (kind == 'set') {
        js += prefix + `var result_${id} = _b_.set.$factory()\n`
    } else {
        js += prefix + `var result_${id} = $B.empty_dict()\n`
    }

    // The comprehension has its own scope: the names bound by its generators
    // are set in a namespace of its own, never in the enclosing scope
    var own_scope = new Scope(`${type.toLowerCase()}_${id}`, 'comprehension', this)
    scopes.push(own_scope)
    js += prefix + `var ${make_scope_name(scopes)} = {},\n` +
          prefix + tab + tab + `locals = ${make_scope_name(scopes)},\n` +
          prefix + tab + tab + `${make_frame_name(scopes)} = frame\n`

    // special case for first generator
    var first = this.generators[0]
    js += prefix + `try {\n`
    indent()
    js += loop_turns(id) +
          prefix + `for (var next_${id} of next_func_${id}) {\n`
    indent()
    js += loop_check(id)
    // assign result of iteration to target
    var name = new $B.ast.Name(`next_${id}`, new $B.ast.Load())
    copy_position(name, first_for.iter)
    name.to_js = function() {return `next_${id}`}

    var assign = new $B.ast.Assign([first.target], name)
    assign.lineno = this.lineno
    js += assign.to_js(scopes) + '\n'

    for (let _if of first.ifs) {
        nb_paren++
        js += prefix + `if ($B.$bool(${$B.js_from_ast(_if, scopes)})) {\n`
        indent()
    }

    for (var comprehension of this.generators.slice(1)) {
        js += comprehension.to_js(scopes)
        nb_paren++
        for (let _if of comprehension.ifs) {
            nb_paren++
        }
    }

    // Translate element. This must be done after translating comprehensions
    // so that target names are bound
    if (kind == 'dict') {
        var key = $B.js_from_ast(this.key, scopes)
        var value
        if(this.value === undefined){
            // syntax {**t for t in dicts}
        }else{
            value = $B.js_from_ast(this.value, scopes)
        }
    } else {
        var elt
        if(this.elt instanceof $B.ast.Starred){
            elt = $B.js_from_ast(this.elt.value, scopes)
        }else{
            elt = $B.js_from_ast(this.elt, scopes)
        }
    }

    var has_await = own_scope.has_await

    // If the element has an "await", attribute has_await is set to the scope
    // Use it to make the function aync or not
    js = `(${has_await ? 'async ' : ''}function(expr) {\n` +
         (has_await ? 'var save_frame_obj = $B.frame_obj;\n' : '') + js

    if (kind == 'list') {
        if(this.elt instanceof $B.ast.Starred){
            js += prefix + `for(var item of $B.make_js_iterator(${elt})){\n`
            indent()
            js += prefix + `result_${id}.push(item)\n`
            dedent()
            js += prefix + '}\n'
        }else{
            js += prefix + `result_${id}.push(${elt})\n`
        }
    } else if (kind == 'set') {
        if(this.elt instanceof $B.ast.Starred){
            js += prefix + `for(var item of $B.make_js_iterator(${elt})){\n`
            indent()
            js += prefix + `$B.set_add(result_${id}, item)\n`
            dedent()
            js += prefix + '}\n'
        }else{
            js += prefix + `$B.set_add(result_${id}, ${elt})\n`
        }
    } else {
        if(value === undefined){
            js += prefix + `for(let [k, v] of $B.dict_key_values(${key})){\n`
            indent()
            js += prefix + `_b_.dict.$setitem(result_${id}, k, v)\n`
            dedent()
            js += prefix + '}\n'
        }else{
            js += prefix + `_b_.dict.$setitem(result_${id}, ${key}, ${value})\n`
        }
    }

    dedent()
    for (var i = 0; i < nb_paren; i++) {
        js += prefix + '}\n'
        dedent()
    }
    js += prefix + `} catch (err) {\n`
    indent()
    if (consumed) {
        // what the generator expression raises: a StopIteration is a
        // RuntimeError (PEP 479)
        js += prefix + `if ($B.is_exc(err, _b_.StopIteration)) {\n` +
              prefix + tab + `var exc_${id} = $B.EXC(_b_.RuntimeError, ` +
                  `"generator raised StopIteration")\n` +
              prefix + tab + `exc_${id}.__cause__ = $B.exception(err)\n` +
              prefix + tab + `err = exc_${id}\n` +
              prefix + `}\n`
    }
    js += (has_await ? prefix + `$B.restore_frame_obj(save_frame_obj, ${comp.locals_name})\n` : '') +
          prefix + `$B.set_exc(err, frame)\n` +
          prefix + `throw err\n`
    dedent()
    js += prefix + `}\n` +
          (has_await ? prefix + `\n$B.restore_frame_obj(save_frame_obj, ${comp.locals_name});` : '')

    js += prefix + `return result_${id}\n`
    dedent()
    js += prefix + `}` + `)(${outmost_expr})\n`
    scopes.pop()
    // With an "await", the comprehension is an async function: its result is
    // awaited where the comprehension is written
    return has_await ? `(await ${js})` : js}

function init_scopes(type, scopes) {
    // Common to Expression and Module
    // Initializes the first scope in scopes
    // namespaces can be passed by exec() or eval()
    var filename = scopes?.symtable?.table?.filename,
        name = $B.url2name[filename]

    if (name) {
        name = name.replace(/-/g, '_') // issue 1958
    } else if (filename === undefined) {
        name = 'exec' //TODO: ???
    } else if (filename.startsWith('<') && filename.endsWith('>')) {
        name = 'exec'
    } else {
        name = filename.replace(/\./g, '_')
    }

    var top_scope = new Scope(name, `${type}`, this),
        block = scopes.symtable.table.blocks.get(fast_id(this))
    if (block && block.$has_import_star) {
        top_scope.has_import_star = true
    }
    scopes.push(top_scope)
    var namespaces = scopes.namespaces
    if (namespaces) {
        top_scope.is_exec_scope = true
        for (let key in namespaces.exec_globals) {
            if (! key.startsWith('$')) {
                top_scope.globals.add(key)
            }
        }
        if (namespaces.exec_locals !== namespaces.exec_globals) {
            if (namespaces.exec_locals[$B.LOCALS_PROXY]) {
                // used for locals in exec / eval
                for (let item of $B.make_js_iterator(namespaces.exec_locals.$target)) {
                    top_scope.locals.add(item)
                }
            } else {
                for (let key in namespaces.exec_locals) {
                    if (! key.startsWith('$')) {
                        top_scope.locals.add(key)
                    }
                }
            }
        }
    }
    return name
}

function compiler_check(obj) {
    var check_func = Object.getPrototypeOf(obj)._check
    if (check_func) {
        console.log('compiler check', Object.getPrototypeOf(obj).constructor.$name)
        alert()
        obj._check()
    }
}

function check_assign_or_delete(obj, target, action) {
    action = action ?? 'assign to'
    if (target instanceof $B.ast.Attribute) {
        if (target.attr == '__debug__') {
            compiler_error(obj, `cannot ${action} __debug__`, target)
        }
    } else if (target instanceof $B.ast.Name) {
        if (target.id == '__debug__') {
            compiler_error(obj, `cannot ${action} __debug__`, target)
        }
    } else if (target instanceof $B.ast.Tuple) {
        for (var elt of target.elts) {
            check_assign_or_delete(elt, elt, action)
        }
    } else if (target instanceof $B.ast.Starred) {
        check_assign_or_delete(obj, target.value, action)
    }
}

function check_is_arg(e) {
    if (! (e instanceof $B.ast.Constant)) {
        return true
    }
    var value = e.value
    return (value === _b_.None
         || value === false
         || value === true
         || value === _b_.Ellipsis)
}

function check_compare(op_name, left, right, scopes) {
    var test_left = check_is_arg(left),
        test_right = check_is_arg(right)
    if (! test_left || ! test_right) {
        var item = test_left ? right : left,
            name = $B.class_name(item.value)
        $B.warn(_b_.SyntaxWarning, `"${op_name}" with '${name}' literal. ` +
                        `Did you mean "=="?`,
                        scopes.filename, item)
    }
}

function check_type_params(ast_obj) {
    var type_params = ast_obj.type_params
    if (Array.isArray(type_params)) {
        var has_defaults = false
        for (var type_param of type_params) {
            if ($B.is_none(type_param.default_value) && has_defaults) {
                throw compiler_error(type_param, `non-default type ` +
                    `parameter '${type_param.name}' follows default type parameter`)
            } else if (! $B.is_none(type_param.default_value)) {
                has_defaults = true
            }
        }
    }
}

function maybe_add_static(attr, scopes) {
    // If last scope is a function inside a class and the value of attr is
    // "self", add attr to the class static_attributes set
    var last = last_scope(scopes)
    if (last.type == "def") {
        var ix = scopes.indexOf(last) - 1
        while (scopes[ix]) {
            last = last_scope(scopes.slice(0, ix + 1))
            if (last.type == "class") {
                last.static_attributes = last.static_attributes ??
                    new Set()
                last.static_attributes.add(attr.attr)
                return
            } else if (last.type == "def") {
                ix = scopes.indexOf(last) - 1
            } else {
                return
            }
        }
    }
}

function add_to_positions(scopes, ast_obj) {
    // add a positions table to the list of positions for current frame
    var up_scope = last_scope(scopes)
    up_scope.positions = up_scope.positions ?? []
    up_scope.positions[up_scope.positions.length] = encode_position(
        ast_obj.lineno, ast_obj.end_lineno,
        ast_obj.col_offset, ast_obj.end_col_offset
    )
    var inum = 1 + 2 * (up_scope.positions.length - 1)
    ast_obj.inum = inum
    return inum
}

$B.ast.Assert.prototype.to_js = function(scopes) {
    var test = $B.js_from_ast(this.test, scopes),
        msg = $B.is_none(this.msg) ? "''" : $B.js_from_ast(this.msg, scopes)

    var inum = add_to_positions(scopes, this.test)
    var js = prefix + `$B.set_lineno(frame, ${this.lineno})\n`
    return js + prefix + `$B.assert(${test}, ${msg}, ${inum})`
}

function annotation_to_str(obj, scopes) {
    return get_source_from_position(scopes, obj)
}

function annotation_code(scopes, scope, ref) {
    // Create function `annotate` inside the class defition JS code
    // Object is passed to py_type.js/$B.class_constructor and handled in
    // py_type.js / make_annotate_func()
    if (scope.annotate) {
        var globals_name = make_scope_name(scopes, scope)
        var annotate = prefix + `var annotate = function(format) {\n`
        indent()
        annotate += prefix + `$B.check_annotate_format(format)\n` +
            prefix + `var FR = $B.module_getattr($B.imported.annotationlib, 'ForwardRef')\n` +
            prefix + `var int_format = $B.int_value(format)\n` +
            prefix + `var current_frame = $B.frame_obj.frame\n` +
            prefix + `var frame = ['__annotate__', {}, current_frame[2], current_frame[3]]\n` +
            prefix + `$B.enter_frame(frame, ${JSON.stringify(scopes.filename)}, ${scope.ast.lineno})\n` +
            prefix + `frame.positions = [${scope.positions}]\n` +
            prefix + `var res = $B.empty_dict()\n` +
            prefix + `var anns = {\n`
        indent()
        var anns = scope.annotate.map(x => prefix + x)
        annotate += anns.join(',\n') + '\n'
        dedent()
        annotate += prefix + '}\n'
        annotate += prefix + `for (var key in anns) {\n`
        indent()
        annotate += prefix + `var [lineno, func] = anns[key]\n`
        annotate += prefix + `try {\n`
        indent()
        annotate += prefix + `$B.$setitem(res, key, func())\n`
        dedent()
        annotate += prefix + `} catch (err) {\n`
        indent()
        annotate += prefix + `$B.set_exc_and_leave(frame, err)\n`
        dedent()
        annotate += prefix + `}\n`
        dedent()
        annotate += prefix + `}\n` +
            prefix + `$B.leave_frame()\n` +
            prefix + `return res\n`
        dedent()
        annotate += prefix + '}\n'
        annotate += prefix + `annotate.$closure = [$B.cell.$factory(${globals_name})]\n`
        return annotate
    } else {
        return prefix + `var annotate\n`
    }
}

$B.ast.AnnAssign.prototype.to_js = function(scopes) {
    var scope = last_scope(scopes)
    var js = ''
    if (scopes.postpone_annotations) {
        var inum = add_to_positions(scopes, this)
    }
    if (! scope.has_annotation) {
        scope.has_annotation = true
        if (scopes.postpone_annotations) {
            scope.locals.add('__annotations__')
            js += prefix + 'locals.__annotations__ = $B.empty_dict()\n'
        } else {
            scope.locals.add('__annotate__')
            scope.annotate = []
            if (scope.type == 'module') {
                js += prefix + `$B.make_module_annotate(locals)\n`
            }
        }
    }
    if (this.target instanceof $B.ast.Name) {
        var ann_value
        if (scopes.postpone_annotations) {
            ann_value = `'${annotation_to_str(this.annotation, scopes)}'`
        } else {
            // set specific attribute for name resolution
            scopes.eval_annotation = true
            ann_value = $B.js_from_ast(this.annotation, scopes)
            delete scopes.eval_annotation
        }
    }
    if (this.value) {
        js += prefix + `var ann = ${$B.js_from_ast(this.value, scopes)}\n`
        if (this.target instanceof $B.ast.Name && this.simple) {
            let scope = bind(this.target.id, scopes),
                mangled = mangle(scopes, scope, this.target.id)
            if (scope.type != "def") {
                // Update __annotations__ only for classes and modules
                if (! scopes.postpone_annotations) {
                    let ann_str = annotation_to_str(this.annotation, scopes)
                    ann_str = `$B.$call(FR, '${ann_str}', {[$B.KW]: [{is_class:true}]})`

                    if (scope.type == 'class') {
                        scope.annotate.push(`${mangled}: [${this.lineno}, ` +
                            `() => int_format == 2 ? ${ann_str} : ${ann_value}]`)
                    } else {
                        js += prefix +
                            `locals.$annotations.${mangled} = ` +
                            `[${this.lineno}, () => int_format == 2 ? ` +
                            `${ann_str} :${ann_value}]\n`
                    }
                } else {
                    js += prefix + `$B.$setitem(locals.__annotations__, ` +
                      `'${mangled}', ${ann_value}, ${inum})\n`
                }
            }
            let target_ref = name_reference(this.target.id, scopes)
            js += prefix + `${target_ref} = ann`
        } else if (this.target instanceof $B.ast.Attribute) {
            js += prefix + `$B.$setattr(${$B.js_from_ast(this.target.value, scopes)}` +
                `, "${this.target.attr}", ann)`
        } else if (this.target instanceof $B.ast.Subscript) {
            js += prefix + `$B.$setitem(${$B.js_from_ast(this.target.value, scopes)}` +
                `, ${$B.js_from_ast(this.target.slice, scopes)}, ann)`
        }
    } else {
        if (this.target instanceof $B.ast.Name) {
            if (this.simple && scope.type != 'def') {
                let mangled = mangle(scopes, scope, this.target.id)
                if (! scopes.postpone_annotations) {
                    if (scope.type == 'class') {
                        scope.annotate.push(`${mangled}: [${this.lineno}, ` +
                            `() => ${ann_value}]`)
                    } else {
                        js += prefix +
                            `locals.$annotations.${mangled} = [${this.lineno}, ` +
                            `() => ${ann_value}]\n`
                    }
                } else {
                    js += prefix + `$B.$setitem(locals.__annotations__, ` +
                    `'${mangled}', ${ann_value}, ${inum})\n`
                }
            }
        }
    }
    return prefix + `$B.set_lineno(frame, ${this.lineno})\n` + js
}

$B.ast.AnnAssign.prototype._check = function() {
    check_assign_or_delete(this, this.target)
}

$B.ast.Assign.prototype.to_js = function(scopes) {
    var js
    if (! this.lineno || this.$loopvar) {
        // this.$loopvar is set for the assignement of a "for" target
        // In this case set_lineno is called by method .next() of the
        // iterator (see code in py_utils / make_js_iterator)
        js = ''
    } else {
        js = prefix + `$B.set_lineno(frame, ${this.lineno})\n`
    }
    var value = $B.js_from_ast(this.value, scopes)

    function assign_one(target, value) {
        if (target instanceof $B.ast.Name) {
            let js = ''
            var [name, binding_scope, up_scope] = get_binding_scope(target.id, scopes)
            if (binding_scope.locals.has(name)) {
                // reassigning the same id in a scope: must call __del__ on
                // the replaced object (needed at least for memoryview)
                var ref = $B.js_from_ast(target, scopes)
                var scope_name = make_scope_name(scopes, binding_scope)
                return prefix + `var $temp = ${value}\n` +
                     prefix + `$B.delete_for_reassign('${name}', ${scope_name})\n` +
                     prefix + $B.js_from_ast(target, scopes) + ' = $temp'
            }
            return js + prefix + $B.js_from_ast(target, scopes) + ' = ' + value
        } else if (target instanceof $B.ast.Starred) {
            return assign_one(target.value, value)
        } else if (target instanceof $B.ast.Subscript) {
            var inum = add_to_positions(scopes, target)
            return prefix + `$B.$setitem(${$B.js_from_ast(target.value, scopes)}` +
                `, ${$B.js_from_ast(target.slice, scopes)}, ${value}, ${inum})`
        } else if (target instanceof $B.ast.Attribute) {
            if (target.value.id == 'self') {
                maybe_add_static(target, scopes)
            }
            var inum = add_to_positions(scopes, target)
            var attr = mangle(scopes, last_scope(scopes), target.attr)
            return prefix + `$B.$setattr1(${$B.js_from_ast(target.value, scopes)}` +
                `, "${attr}", ${value}, ${inum})`
        }
    }

    function assign_many(target, value) {
        var js = ''
        var nb_targets = target.elts.length,
            has_starred = false,
            nb_after_starred
        for (var i = 0, len = nb_targets; i < len; i++) {
            if (target.elts[i] instanceof $B.ast.Starred) {
                has_starred = true
                nb_after_starred = len - i - 1
                break
            }
        }
        var iter_id = 'it_' + make_id()
        var inum = add_to_positions(scopes, target)
        js += prefix + `var ${iter_id} = $B.unpacker(${value}, ${nb_targets}, ` +
             `${has_starred}`
        if (nb_after_starred !== undefined) {
            js += `, ${nb_after_starred}`
        }

        js += `, ${inum})\n`
        var assigns = []
        for (var elt of target.elts) {
            if (elt instanceof $B.ast.Starred) {
                assigns.push(assign_one(elt, `${iter_id}.read_rest()`))
            }else if(elt instanceof $B.ast.List ||
                    elt instanceof $B.ast.Tuple){
                assigns.push(assign_many(elt, `${iter_id}.read_one()`))
            } else {
                assigns.push(assign_one(elt, `${iter_id}.read_one()`))
            }
        }
        js += assigns.join('\n')
        return js
    }

    // evaluate value once
    if (this.targets.length == 1) {
        let target = this.targets[0]
        if (target instanceof $B.ast.Subscript ||
                target instanceof $B.ast.Attribute) {
            // the value first, then the target's object and subscript
            let value_id = 'v' + make_id()
            js += prefix + `var ${value_id} = ${value}\n`
            js += assign_one(target, value_id)
            return js
        }
        if(! (target instanceof $B.ast.Tuple) &&
               ! (target instanceof $B.ast.List)){
            js += assign_one(this.targets[0], value)
            return js
        }
    }
    var value_id = 'v' + make_id()
    js += prefix + `var ${value_id} = ${value}\n`

    var assigns = []
    for (let target of this.targets) {
        if(! (target instanceof $B.ast.Tuple) &&
               ! (target instanceof $B.ast.List)){
           assigns.push(assign_one(target, value_id))
        } else {
            assigns.push(assign_many(target, value_id))
        }
    }

    js += assigns.join('\n')
    return js
}


$B.ast.Assign.prototype._check = function(scopes) {
    for (var target of this.targets) {
        check_assign_or_delete(this, target)
    }
}

$B.ast.AsyncFor.prototype.to_js = function(scopes) {
    if (! (last_scope(scopes).ast instanceof $B.ast.AsyncFunctionDef)) {
        compiler_error(this, "'async for' outside async function")
    }
    return $B.ast.For.prototype.to_js.bind(this)(scopes)
}

$B.ast.AsyncFunctionDef.prototype.to_js = function(scopes) {
    return $B.ast.FunctionDef.prototype.to_js.bind(this)(scopes)
}

$B.ast.AsyncWith.prototype.to_js = function(scopes) {
    /*
        async with EXPR as VAR:
            BLOCK

    is equivalent to

        mgr = (EXPR)
        aexit = type(mgr).__aexit__
        aenter = type(mgr).__aenter__

        VAR = await aenter(mgr)
        try:
            BLOCK
        except:
            if not await aexit(mgr, *sys.exc_info()):
                raise
        else:
            await aexit(mgr, None, None, None)
    */

    if (! (last_scope(scopes).ast instanceof $B.ast.AsyncFunctionDef)) {
        compiler_error(this, "'async with' outside async function")
    }

    function bind_vars(vars, scopes) {
        if (vars instanceof $B.ast.Name) {
            bind(vars.id, scopes)
        } else if (vars instanceof $B.ast.Tuple) {
            for (var var_item of vars.elts) {
                bind_vars(var_item, scopes)
            }
        }
    }

    function add_item(item, js) {
        var id = make_id()
        var s = prefix + `var mgr_${id} = ` +
              $B.js_from_ast(item.context_expr, scopes) + ',\n'
        indent(2)
        s += prefix + `mgr_type_${id} = _b_.type.$factory(mgr_${id}),\n` +
             prefix + `aexit_${id} = $B.$getattr(mgr_type_${id}, '__aexit__'),\n` +
             prefix + `aenter_${id} = $B.$getattr(mgr_type_${id}, '__aenter__'),\n` +
             prefix + `value_${id} = await $B.promise($B.$call(aenter_${id}, mgr_${id})),\n` +
             prefix + `exc_${id} = true\n`
        if (has_generator) {
            // add/update attribute used to close context managers in
            // leave_frame()
            s += prefix + `locals.$context_managers = locals.$context_managers || []\n` +
                 `locals.$context_managers.push(mgr_${id})\n`
        }
        dedent(2)
        s += prefix + 'try {\n'
        indent()
        s += prefix + 'try {\n'
        indent()
        if (! $B.is_none(item.optional_vars)) {
            //bind_vars(item.optional_vars, scopes)
            var value = {to_js: function() {return `value_${id}`}}
            copy_position(value, _with)
            var assign = new $B.ast.Assign([item.optional_vars], value)
            copy_position(assign, _with)
            s += assign.to_js(scopes) + '\n'
        }
        s += js
        dedent()
        s += prefix + `} catch (err_${id}) {\n`
        indent()
        s += prefix + `exc_${id} = false\n` +
             prefix + `err_${id} = $B.exception(err_${id}, frame)\n` +
             prefix + `var lineno_${id} = frame.$lineno\n` +
             prefix + `frame.$lineno = ${lineno}\n` +
             prefix + `var $b = await $B.promise(aexit_${id}(mgr_${id}, $B.get_class(err_${id}), \n` +
             prefix + tab.repeat(4) + `err_${id}, $B.$getattr(err_${id}, '__traceback__')))\n` +
             prefix + `if (! $B.$bool($b)) {\n` +
             prefix + tab + `frame.$lineno = lineno_${id}\n` +
             prefix + tab + `throw err_${id}\n` +
             prefix + `}\n`
        dedent()
        s += prefix + `}\n`
        dedent()
        s += prefix + `}finally{\n`
        indent()
        s += prefix + `if (exc_${id}) {\n` +
             prefix + tab + `frame.$lineno = ${lineno}\n` +
             prefix + tab + `await $B.promise(aexit_${id}(mgr_${id}, _b_.None, _b_.None, _b_.None))\n` +
             prefix + `}\n`
        dedent()
        s += prefix + `}\n`
        return s
    }

    var _with = this,
        scope = last_scope(scopes),
        lineno = this.lineno
    delete scope.is_generator

    // bind context managers aliases first
    for (let item of this.items.slice().reverse()) {
        if (! $B.is_none(item.optional_vars)) {
            bind_vars(item.optional_vars, scopes)
        }
    }

    indent(2)
    var js = add_body(this.body, scopes) + '\n'
    dedent(2)
    var has_generator = scope.is_generator
    for (let item of this.items.slice().reverse()) {
        js = add_item(item, js)
    }
    return prefix + `$B.set_lineno(frame, ${this.lineno})\n` + js
}

$B.ast.Attribute.prototype.to_js = function(scopes) {
    var attr = mangle(scopes, last_scope(scopes), this.attr)
    var inum = add_to_positions(scopes, this)
    return `$B.$getattr_pep657(${$B.js_from_ast(this.value, scopes)}, ` +
           `'${attr}', ${inum})`
}

$B.ast.AugAssign.prototype.to_js = function(scopes) {
    var js,
        op_class = this.op.$name ? this.op : this.op.constructor
    for (var op in $B.op2ast_class) {
        if ($B.op2ast_class[op][1] === op_class) {
            var iop = op + '='
            break
        }
    }

    var value = $B.js_from_ast(this.value, scopes)

    if (this.target instanceof $B.ast.Name) {
        var scope = name_scope(this.target.id, scopes)
        if (! scope.found) {
            // The left part of the assignment must be an attribute of a
            // namespace (global or local), not a call to $B.resolve
            let left_scope = scope.resolve == 'global' ?
                make_globals_name(scopes) : 'locals'
            js = prefix + `${left_scope}.${this.target.id} = $B.augm_assign(` +
                make_ref(this.target.id, scopes, scope, this.target) + `, '${iop}', ${value})`
        } else {
            let ref = `${make_scope_name(scopes, scope.found)}.${this.target.id}`
            js = prefix + `${ref} = $B.augm_assign(${ref}, '${iop}', ${value})`
        }
    } else if (this.target instanceof $B.ast.Subscript) {
        js = prefix + `$B.$setitem((locals.$tg = ${this.target.value.to_js(scopes)}), ` +
            `(locals.$key = ${this.target.slice.to_js(scopes)}), ` +
            `$B.augm_assign($B.$getitem(locals.$tg, locals.$key), '${iop}', ${value}))`
    } else if (this.target instanceof $B.ast.Attribute) {
        let mangled = mangle(scopes, last_scope(scopes), this.target.attr)
        js = prefix + `$B.$setattr((locals.$tg = ${this.target.value.to_js(scopes)}), ` +
            `'${mangled}', $B.augm_assign(` +
            `$B.$getattr(locals.$tg, '${mangled}'), '${iop}', ${value}))`
    } else {
        let target = $B.js_from_ast(this.target, scopes),
            value = $B.js_from_ast(this.value, scopes)
        js = prefix + `${target} = $B.augm_assign(${target}, '${iop}', ${value})`
    }
    return prefix + `$B.set_lineno(frame, ${this.lineno})\n` + js
}

$B.ast.AugAssign.prototype._check = function() {
    check_assign_or_delete(this, this.target)
}

$B.ast.Await.prototype.to_js = function(scopes) {
    var ix = scopes.length - 1
    while (scopes[ix].parent) {
        ix--
    }
    // Increment the number of 'await' in scope. Used to detect if
    // comprehensions inside the scope have 'await'
    scopes[ix].nb_await = scopes[ix].nb_await === undefined ? 1 :
                          scopes[ix].nb_await + 1
    while(scopes[ix].ast instanceof $B.ast.ListComp ||
            scopes[ix].ast instanceof $B.ast.DictComp ||
            scopes[ix].ast instanceof $B.ast.SetComp ||
            scopes[ix].ast instanceof $B.ast.GeneratorExp){
        scopes[ix].has_await = true
        ix--
        // skip the blocks (if, for, try...) the comprehension is written in
        while (scopes[ix].parent) {
            ix--
        }
    }
    if (scopes[ix].ast instanceof $B.ast.AsyncFunctionDef) {
        scopes[ix].has_await = true
        return `await $B.promise(${$B.js_from_ast(this.value, scopes)})`
    } else if (scopes[ix].ast instanceof $B.ast.FunctionDef) {
        compiler_error(this, "'await' outside async function", this.value)
    } else {
        compiler_error(this, "'await' outside function", this.value)
    }
}

$B.ast.BinOp.prototype.to_js = function(scopes) {
    var res
    var inum = add_to_positions(scopes, this)
    var name = this.op.constructor.$name
    var op = opclass2dunder[name]
    if(this.left instanceof $B.ast.Constant &&
            this.right instanceof $B.ast.Constant){
        // calculate result at translation time
        try {
            res = $B.rich_op(op, this.left.value, this.right.value)
            if (typeof res == 'string' && op !== '__add__') {
                throw Error()
            }
            var ast_obj = new $B.ast.Constant(res)
            return ast_obj.to_js(scopes)
        } catch (err) {
            // error will be handled at runtime
        }
    }
    var left = $B.js_from_ast(this.left, scopes),
        right = $B.js_from_ast(this.right, scopes)
    return `$B.rich_op('${op}', ${left}, ${right}, ${inum})`
}

$B.ast.BoolOp.prototype.to_js = function(scopes) {
    // The expression x and y first evaluates x; if x is false, its value is
    // returned; otherwise, y is evaluated and the resulting value is
    // returned.
    // The expression x or y first evaluates x; if x is true, its value is
    // returned; otherwise, y is evaluated and the resulting value is
    // returned.
    var tests = []
    if (this.$dont_evaluate) {
        // If the expression is the test of "if" or "while", it's useless to
        // compute the value, the boolean value is enough
        let op = this.op instanceof $B.ast.And ? ' && ' : ' || '
        for (let i = 0, len = this.values.length; i < len; i++) {
            let value = this.values[i]
            tests.push(`$B.$bool(${$B.js_from_ast(value, scopes)})`)
        }
        return '(' + tests.join(op) + ')'
    } else {
        let op = this.op instanceof $B.ast.And ? '! ' : ''
        for (let i = 0, len = this.values.length; i < len; i++) {
            let value = this.values[i]
            if (i < len - 1) {
                tests.push(`${op}$B.$bool(locals.$test = ` +
                    `${$B.js_from_ast(value, scopes)}) ? locals.$test : `)
            } else {
                tests.push(`${$B.js_from_ast(value, scopes)}`)
            }
        }
    }
    return '(' + tests.join('') + ')'

}

function in_loop(scopes) {
    return last_scope(scopes).$loops
    /*
    for (var scope of scopes.slice().reverse()) {
        if(scope.ast instanceof $B.ast.For ||
                scope.ast instanceof $B.ast.While){
            return true
        }
    }
    return false
    */
}

$B.ast.Break.prototype.to_js = function(scopes) {
    if (! in_loop(scopes)) {
        console.log('scopes', scopes.slice())
        compiler_error(this, "'break' outside loop")
    }
    var js = ''
    for (var scope of scopes.slice().reverse()) {
        if(scope.ast instanceof $B.ast.For ||
                scope.ast instanceof $B.ast.While){
            js += prefix + `no_break_${scope.id} = false\n`
            break
        }
    }
    js += prefix + `break`
    return js
}

// The builtins that read a generator expression handed alone to them through
// to its end before anything else, or add each value as it comes: the
// expression is built as the list or the set comprehension it then reads as,
// with no generator.
var CONSUMERS = {
    '_b_.tuple': 'list', '_b_.list': 'list', '_b_.sorted': 'list',
    '_b_.set': 'set', '_b_.frozenset': 'set'
}

// Names whose call reads the frame it is made in, which for a generator
// expression is its own
var FRAME_READERS = new Set(['locals', 'vars', 'dir', 'eval', 'exec', 'super'])

function reads_frame(node) {
    if (node instanceof $B.ast.Name) {
        return FRAME_READERS.has(node.id)
    }
    for (var field of node.constructor._fields ?? []) {
        var value = node[field]
        for (var item of Array.isArray(value) ? value : [value]) {
            if (item?.constructor?._fields !== undefined && reads_frame(item)) {
                return true
            }
        }
    }
    return false
}

function consumed_genexpr(call, scopes) {
    if (call.args.length != 1 || call.keywords.length > 0 ||
            ! (call.args[0] instanceof $B.ast.GeneratorExp)) {
        return false
    }
    // an "await" in it makes an asynchronous generator
    var block = scopes.symtable.table.blocks.get(fast_id(call.args[0]))
    return ! block.coroutine && ! reads_frame(call.args[0])
}

$B.ast.Call.prototype.to_js = function(scopes) {
    var inum = add_to_positions(scopes, this)
    var js

    if (this.func instanceof $B.ast.Attribute) {
        var attr = mangle(scopes, last_scope(scopes), this.func.attr)
        var obj = $B.js_from_ast(this.func.value, scopes)
        // "sep".join(genexpr) reads all the values first
        if (attr == 'join' && this.func.value instanceof $B.ast.Constant &&
                typeof this.func.value.value == 'string' &&
                consumed_genexpr(this, scopes)) {
            return `$B.call_attr(${obj}, 'join', ${inum}, ` +
                `${make_comp.bind(this.args[0])(scopes, 'list')})`
        }
        js = `$B.call_attr(${obj}, '${attr}', ${inum}, `
    } else {
        var func =  $B.js_from_ast(this.func, scopes)
        if (Object.hasOwn(CONSUMERS, func) && consumed_genexpr(this, scopes)) {
            return `$B.$call_with_position(${func}, ${inum}, ` +
                `${make_comp.bind(this.args[0])(scopes, CONSUMERS[func])})`
        }
        js = `$B.$call_with_position(${func}, ${inum}, `
    }
    var args = make_args.bind(this)(scopes)

    return js + `${args})`
}

$B.ast.Call.prototype._check = function() {
    for (var kw of this.keywords) {
        if (kw.arg == '__debug__') {
            compiler_error(this, "cannot assign to __debug__", kw)
        }
    }
}

function make_args(scopes) {
    var js = '',
        named_args = [],
        named_kwargs = [],
        starred_kwargs = []

    var kwds = new Set()
    for (var keyword of this.keywords) {
        if (! $B.is_none(keyword.arg)) {
            if (kwds.has(keyword.arg)) {
                compiler_error(keyword,
                    `keyword argument repeated: ${keyword.arg}`)
            }
            kwds.add(keyword.arg)
            named_kwargs.push(
                `${keyword.arg}: ${$B.js_from_ast(keyword.value, scopes)}`)
        } else {
            starred_kwargs.push($B.js_from_ast(keyword.value, scopes))
        }
    }

    var args_list = []
    for (let arg of this.args) {
        if (arg instanceof $B.ast.Starred) {
            var starred_arg = $B.js_from_ast(arg.value, scopes)
            args_list.push(`..._b_.list.$unpack(${starred_arg})`)
        } else {
            args_list.push($B.js_from_ast(arg, scopes))
        }
    }

    if (named_kwargs.length + starred_kwargs.length > 0) {
        var kw = `{${named_kwargs.join(', ')}}`
        for (var starred_kwarg of starred_kwargs) {
            kw += `, ${starred_kwarg}`
        }
        kw = `{[$B.KW]: [${kw}]}`
        args_list.push(kw)
    }
    return js + `${args_list.join(', ')}`
}

$B.ast.ClassDef.prototype.to_js = function(scopes) {
    // scope where class name is bound
    var binding_scope = bind(this.name, scopes)

    // scope for name resolution: first scope above current scope that is not
    // a class
    let enclosing_scope = get_enclosing_scope(scopes, binding_scope)

    var class_scope = new Scope(this.name, 'class', this)

    var js = '',
        locals_name = 'locals_' + qualified_scope_name(scopes, class_scope),
        ref = this.name + make_id(),
        glob = scopes[0].name,
        globals_name = make_globals_name(scopes),
        decorators = [],
        decorated = false
    for (let dec of this.decorator_list) {
        decorated = true
        var dec_id = 'decorator' + make_id()
        decorators.push(dec_id)
        js += prefix + `$B.set_lineno(frame, ${dec.lineno})\n` +
              prefix + `var ${dec_id} = ${$B.js_from_ast(dec, scopes)}\n`
    }

    js += prefix + `$B.set_lineno(frame, ${this.lineno}, 'ClassDef')\n`
    var qualname = lexical_qualname(this.name, scopes)

    var bases = this.bases.map(x =>
        x instanceof $B.ast.Starred ?
            `...$B.make_js_iterator(${$B.js_from_ast(x.value, scopes)})` :
            $B.js_from_ast(x, scopes))
    var has_type_params = this.type_params.length > 0
    if (has_type_params) {
        check_type_params(this)
        js += prefix + `function TYPE_PARAMS_OF_${this.name}() {\n`
        indent()
        js += prefix + `$B.import('_typing')\n` +
              prefix + `var _typing = $B.imported._typing\n`
        var params = [],
            need_typing_module
        for (let item of this.type_params) {
            if (item instanceof $B.ast.TypeVar) {
                params.push(`${item.name}`)
            } else if (item instanceof $B.ast.TypeVarTuple) {
                params.push(`unpack(${item.name})`)
                need_typing_module = true
            } else if (item instanceof $B.ast.ParamSpec) {
                params.push(`${item.name}`)
            }
        }
        bases.push(`generic_base`)
        if (need_typing_module) {
            js += prefix + `$B.import('typing')\n` +
                  prefix + 'var typing = $B.imported.typing\n' +
                  prefix + `var Unpack = $B.module_getattr(typing, 'Unpack')\n` +
                  prefix + `var unpack = x => $B.$getitem(Unpack, x)\n`
        }
        var name_map = new Map()
        for (let item of this.type_params) {
            var name,
                param_type = item.constructor.$name
            if (['TypeVar', 'TypeVarTuple', 'ParamSpec'].includes(param_type)) {
                name = item.name
            } else {
                name = item.name.id
            }
            name_map.set(item, name)
            js += prefix + `var ${name} = $B.$call($B.module_getattr(_typing, '${param_type}'), '${name}')\n`
        }
        js += prefix + `var Generic = $B.module_getattr(_typing, 'Generic')\n` +
              prefix + `var class_gi = $B.$getattr(Generic, '__class_getitem__')\n` +
              prefix + `var generic_base = $B.$call(class_gi, ` +
                ` $B.fast_tuple([${params.join(', ')}]))\n`
    }

    var metaclass,
        kwds = []
    for (var keyword of this.keywords) {
        var kw_value = $B.js_from_ast(keyword.value, scopes)
        kwds.push(`${keyword.arg}: ` + kw_value)
        if (keyword.arg == 'metaclass') {
            metaclass = keyword.value
        }
    }

    // Detect doc string
    var docstring = extract_docstring(this, scopes)

    var inum = add_to_positions(scopes, this)

    js += prefix + `var ${ref} = (function(name, bases, keywords) {\n`
    indent()
    js += prefix + `$B.frame_obj.frame.inum = ${inum}\n`
    js += prefix + `var resolved_bases = $B.resolve_mro_entries(bases)\n`
    js += prefix + `var metaclass = $B.get_metaclass(name, resolved_bases`

    if (metaclass) {
        js += `, keywords.metaclass`
    }
    js += ')\n'

    js += prefix + `var class_dict = $B.make_class_namespace(metaclass, ` +
              `name, "${qualname}", bases, resolved_bases)\n` +
          prefix + `var ${locals_name} = $B.dict_proxy(class_dict),\n`

    indent(2)
    js += prefix + `locals = ${locals_name}\n`
    dedent(2)

    js += prefix + `locals.__doc__ = ${docstring}\n` +
          prefix + `locals.__module__ = $B.frame_obj.frame[3].__name__\n` +
          prefix + `locals.__qualname__ = "${qualname}"\n` +
          prefix + `locals.__firstlineno__ = ${this.lineno}\n`

    js += prefix + `var frame = [name, locals, ${JSON.stringify(glob)}, ${globals_name}]\n` +
          prefix + `let ${make_frame_name(scopes, class_scope)} = frame\n` +
          prefix + `frame.enclosing = ${make_frame_name(scopes, enclosing_scope)}\n` +
          prefix + `$B.enter_frame(frame, __file__, ${this.lineno})\n` +
          prefix + `var _frame_obj = $B.frame_obj\n` +
          prefix + 'try {\n'
    indent()
    js += prefix + `if (frame.$f_trace !== _b_.None) {\n` +
          prefix + tab + `$B.trace_line()\n` +
          prefix + `}\n`

    if (has_type_params) {
        var tp_refs = []
        for (var item of this.type_params) {
            tp_refs.push(`${name_map.get(item)}`)
        }
        js += prefix + `locals.__type_params__ = $B.fast_tuple([${tp_refs.join(', ')}])\n`
    }

    scopes.push(class_scope)

    var index_for_positions = js.length

    js += add_body(this.body, scopes) + '\n'

    var static_attrs = []
    if (class_scope.static_attributes) {
        static_attrs = Array.from(class_scope.static_attributes).map(x => `"${x}"`)
    }
    js += prefix + `locals.__static_attributes__ = $B.fast_tuple([${static_attrs}])\n`

    if (class_scope.positions) {
        js = js.substr(0, index_for_positions) +
             prefix + `frame.positions = [${class_scope.positions}]\n` +
             js.substr(index_for_positions)
    }

    scopes.pop()

    js += annotation_code(scopes, class_scope, class_ref)

    js += prefix + `$B.make_annotate_func(class_dict, annotate, frame)\n`

    js += prefix + `var kls = $B.$class_constructor('${qualname}', ` +
              `class_dict, metaclass, resolved_bases, bases, ` +
              `keywords)\n` +
          prefix + '$B.trace_return_and_leave(frame, _b_.None)\n' +
          prefix + 'return kls\n'
    dedent()
    js += prefix + `} catch (err) {\n`
    indent()
    js += prefix + `$B.set_exc_and_leave(frame, err)\n`
    dedent()
    js += prefix + '}\n'

    dedent()
    js += prefix + `})('${this.name}', ` +
          `$B.fast_tuple([${bases}]), {${kwds.join(', ')}})\n`

    if (has_type_params) {
        js += prefix + `return ${ref}\n`
        dedent()
        js += prefix + '}\n'
    }

    var scope_name = make_scope_name(scopes, binding_scope)
    var class_ref = scope_name + '.' + mangle(scopes, binding_scope, this.name)

    js += prefix
    if (decorated) {
        class_ref = `decorated${make_id()}`
        js += 'var '
    }

    js += `${class_ref} = `
    if (has_type_params) {
        js += `TYPE_PARAMS_OF_${this.name}()\n`
    } else {
        js += `${ref}\n`
    }
    if (decorated) {
        js += prefix + reference(scopes, binding_scope, this.name) + ' = '
        var decorate = class_ref
        for (let dec of decorators.reverse()) {
            decorate = `$B.$call(${dec}, ${decorate})`
        }
        js += decorate + '\n'
    }

    return js
}

$B.ast.Compare.prototype.to_js = function(scopes) {
    var test_left = check_is_arg(this.left)
    var left = $B.js_from_ast(this.left, scopes),
        comps = []
    var len = this.ops.length,
        prefix

    for (var i = 0; i < len; i++) {
        var name = this.ops[i].$name ? this.ops[i].$name : this.ops[i].constructor.$name,
            op = opclass2dunder[name],
            right = this.comparators[i]
        if (op === undefined) {
            console.log('op undefined', this.ops[i])
            alert()
        }
        // For chained comparison, store each intermediate result in locals.$op
        prefix = i < len - 1 ? 'locals.$op = ' : ''
        if (this.ops[i] instanceof $B.ast.In) {
            comps.push(`$B.$is_member(${left}, ` +
                `${prefix}${$B.js_from_ast(right, scopes)})`)
        } else if (this.ops[i] instanceof $B.ast.NotIn) {
            comps.push(`! $B.$is_member(${left}, ` +
                `${prefix}${$B.js_from_ast(right, scopes)})`)
        } else if (this.ops[i] instanceof $B.ast.Is) {
            check_compare('is', this.left, right, scopes)
            comps.push(`$B.$is(${left}, ` +
                `${prefix}${$B.js_from_ast(right, scopes)})`)
        } else if (this.ops[i] instanceof $B.ast.IsNot) {
            check_compare('is not', this.left, right, scopes)
            comps.push(`! $B.$is(${left}, ` +
                `${prefix}${$B.js_from_ast(right, scopes)})`)
        } else {
            comps.push(`$B.rich_comp('${op}', ${left}, ` +
                `${prefix}${$B.js_from_ast(right, scopes)})`)
        }
        if (len > 1) {
            left = 'locals.$op'
        }
    }
    return comps.join(' && ')
}

$B.ast.comprehension.prototype.to_js = function(scopes) {
    var id = make_id(),
        iter = $B.js_from_ast(this.iter, scopes)

    var js = prefix + `var next_func_${id} = $B.make_js_iterator(${iter}, frame, ${this.lineno})\n` +
             loop_turns(id) +
             prefix + `for (var next_${id} of next_func_${id}) {\n`
    indent()
    js += loop_check(id)
    // assign result of iteration to target
    var name = new $B.ast.Name(`next_${id}`, new $B.ast.Load())
    copy_position(name, this.target)
    name.to_js = function() {return `next_${id}`}
    var assign = new $B.ast.Assign([this.target], name)
    copy_position(assign, this.target)
    js += assign.to_js(scopes) + '\n'

    for (var _if of this.ifs) {
        js += prefix + `if ($B.$bool(${$B.js_from_ast(_if, scopes)})) {\n`
        indent()
    }

    return js
}

$B.ast.Constant.prototype.to_js = function(scopes) {
    if (this.kind === $B.JSObj) {
        console.log('constant kind', this.kind)
    }
    if (this.value === true || this.value === false) {
        return this.value + ''
    } else if (this.value === _b_.None) {
        return '_b_.None'
    } else if (typeof this.value == "string" || this.value instanceof String) {
        var s = this.value,
            srg = $B.surrogates(s) // in py_string.js
        if (srg.length == 0) {
            return `'${s}'`
        }
        // Box at runtime so the surrogate positions are computed on the
        // evaluated string literal, not on the escaped source s (see
        // $B.surrogates): emitting the positions here used the escaped form
        // and put them off by one for any literal with a backslash before an
        // astral character.
        return `$B.String('${s}')`
    }
    var klass = $B.get_class(this.value)
    if (klass === _b_.bytes) {
        return `_b_.bytes.$factory([${this.value.source}])`
    } else if (typeof this.value == "number") {
        if (Number.isInteger(this.value)) {
            return this.value
        } else {
            return `(new $B.Float(this.value))`
        }
    } else if (typeof this.value == "bigint") {
        return `${this.value}n`
    } else if (klass === _b_.float) {
        return `(new $B.Float(${this.value.value}))`
    } else if (klass === _b_.complex) {
        // a template literal prints -0 as 0
        let [real, imag] = [this.value.real.value, this.value.imag.value].map(
            x => Object.is(x, -0) ? '-0' : x)
        return `$B.make_complex(${real}, ${imag})`
    } else if (this.value === _b_.Ellipsis) {
        return `_b_.Ellipsis`
    } else if ($B.is_tuple(this.value)) {
        let res = []
        for (let item of this.value) {
            let constant = new $B.ast.Constant(item)
            res.push(constant.to_js(scopes))
        }
        return `$B.fast_tuple([${res}])`
    } else if ($B.$isinstance(this.value, _b_.frozenset)) {
        let res = []
        for (let item of this.value) {
            let constant = new $B.ast.Constant(item)
            res.push(constant.to_js(scopes))
        }
        return `$B.$call(_b_.frozenset, [${res}])`
    } else {
        console.log('invalid value', this, this.value)
        console.log(Error('trace').stack)
        $B.RAISE(_b_.TypeError,
            `got an invalid type in Constant: ${$B.class_name(this.value)}`
        )
    }
}

$B.ast.Continue.prototype.to_js = function(scopes) {
    if (! in_loop(scopes)) {
        compiler_error(this, "'continue' not properly in loop")
    }
    return prefix + 'continue'
}

$B.ast.Delete.prototype.to_js = function(scopes) {
    var js = ''
    for (var target of this.targets) {
        var inum = add_to_positions(scopes, target)
        if (target instanceof $B.ast.Name) {
            var scope = name_scope(target.id, scopes)
            var locals_id = 'null'
            if (scope.found) {
                scope.found.locals.delete(target.id)
                locals_id = 'locals_' +
                    qualified_scope_name(scopes, scope.found)
                js += `$B.$delete("${target.id}", ${locals_id}, ${inum})\n`
            } else {
                js += `$B.$delete('${target.id}', '${scope.resolve}', ${inum})\n`
            }
        } else if (target instanceof $B.ast.Subscript) {
            js += `$B.$delitem(${$B.js_from_ast(target.value, scopes)}, ` +
                  `${$B.js_from_ast(target.slice, scopes)}, ${inum})\n`
        } else if (target instanceof $B.ast.Attribute) {
            js += `$B.$delattr(${$B.js_from_ast(target.value, scopes)}, ` +
                  `'${target.attr}', ${inum})\n`
        }
    }
    return prefix + `$B.set_lineno(frame, ${this.lineno})\n` +
           prefix + js
}

$B.ast.Delete.prototype._check = function() {
    for (var target of this.targets) {
        check_assign_or_delete(this, target, 'delete')
    }
}

$B.ast.Dict.prototype.to_js = function(scopes) {
    var items = [],
        keys = this.keys,
        has_packed = false

    function no_key(i) {
        return keys[i] === _b_.None || keys[i] === undefined
    }

    // Build arguments = a list of 2-element lists
    for (let i = 0, len = this.keys.length; i < len; i++) {
        if (no_key(i)) {
            // format **t
            has_packed = true
            items.push('_b_.list.$factory(_b_.dict.tp_funcs.items(' +
                      $B.js_from_ast(this.values[i], scopes) + '))')
        } else {
            var item = `[${$B.js_from_ast(this.keys[i], scopes)}, ` +
                       `${$B.js_from_ast(this.values[i], scopes)}`
            if (this.keys[i] instanceof $B.ast.Constant) {
                var v = this.keys[i].value
                if (typeof v == 'string') {
                    item += ', ' + $B.$hash(string_from_ast_value(v))
                } else {
                    try {
                        var hash = $B.$hash(this.keys[i].value)
                        // a hash past 2 ** 53 is a BigInt, written as one
                        item += `, ${hash}${typeof hash == 'bigint' ? 'n' : ''}`
                    } catch (err) {
                        // not hashable, will be raised at runtime
                    }
                }
            }
            items.push(item + ']')
        }
    }
    if (! has_packed) {
        return `_b_.dict.$literal([${items}])`
    }
    // dict display has items of the form **t
    var first = no_key(0) ? items[0] : `[${items[0]}]`,
        js = '_b_.dict.$literal(' + first
    for (let i = 1, len = items.length; i < len; i++) {
        let arg = no_key(i) ? items[i] : `[${items[i]}]`
        js += `.concat(${arg})`
    }
    return js + ')'
}

$B.ast.DictComp.prototype.to_js = function(scopes) {
    return make_comp.bind(this)(scopes)
}

$B.ast.Expr.prototype.to_js = function(scopes) {
    return prefix + `$B.set_lineno(frame, ${this.lineno});\n` +
           prefix + $B.js_from_ast(this.value, scopes)
}

$B.ast.Expression.prototype.to_js = function(scopes) {
    init_scopes.bind(this)('expression', scopes)
    var res = $B.js_from_ast(this.body, scopes)
    var positions = scopes[scopes.length - 1].positions
    if (positions) {
        res = prefix + `(frame.positions = [${positions}], ` +
              res +')'
    }
    return res
}

$B.ast.For.prototype.to_js = function(scopes) {
    // Create a new scope with the same name to avoid binding in the enclosing
    // scope.
    var id = make_id(),
        iter = $B.js_from_ast(this.iter, scopes),
        js = prefix + `frame.$lineno = ${this.lineno}\n`
    // Create a new scope with the same name to avoid binding in the enclosing
    // scope.
    var scope = $B.last(scopes),
        new_scope = copy_scope(scope, this, id)
    incr_loop(scopes)
    scopes.push(new_scope)
    var inum = add_to_positions(scopes, this.iter)

    if (this instanceof $B.ast.AsyncFor) {
        js += prefix + `var no_break_${id} = true,\n` +
              prefix + tab + tab + `iter_${id} = ${iter},\n` +
              prefix + tab + tab + `type_${id} = _b_.type.$factory(iter_${id})\n` +
              prefix + `iter_${id} = $B.$call($B.$getattr(type_${id}, "__aiter__"), iter_${id})\n` +
              loop_turns(id) +
              prefix + `while (true) {\n`
        indent()
        js += loop_check(id) +
              prefix + `try {\n`+
              prefix + tab + `var next_${id} = await $B.promise($B.$call(_b_.anext, iter_${id}))\n` +
              prefix + `} catch (err) {\n`+
              prefix + tab + `if ($B.is_exc(err, [_b_.StopAsyncIteration])) {\n` +
              prefix + tab + tab + `break\n` +
              prefix + tab + `} else {\n` +
              prefix + tab + tab + `throw err\n` +
              prefix + tab + '}\n' +
              prefix + `}\n`
        dedent()
    } else {
        js += prefix + `var no_break_${id} = true,\n` +
              prefix + tab + tab + `iterator_${id} = ${iter}\n`
        js += loop_turns(id) +
              prefix + `for(var next_${id} of $B.make_js_iterator(` +
                  `iterator_${id}, frame, ${this.lineno}, ${this.iter.inum})){\n`
    }
    // assign result of iteration to target
    var name = new $B.ast.Name(`next_${id}`, new $B.ast.Load())
    copy_position(name, this.iter)
    name.to_js = function() {return `next_${id}`}
    var assign = new $B.ast.Assign([this.target], name)
    assign.$loopvar = true
    copy_position(assign, this.target)

    indent()

    if (! (this instanceof $B.ast.AsyncFor)) {
        js += loop_check(id)
    }
    js += assign.to_js(scopes) + '\n'

    js += add_body(this.body, scopes)

    dedent()
    js += '\n' + prefix + '}\n' // close 'while' loop

    scopes.pop()
    decr_loop(scopes)

    if (this.orelse.length > 0) {
        js += prefix + `if (no_break_${id}) {\n`
        indent()
        js += add_body(this.orelse, scopes) + '\n'
        dedent()
        js += prefix + '}\n'
    }

    return js
}

$B.ast.FormattedValue.prototype.to_js = function(scopes) {
    var value = $B.js_from_ast(this.value, scopes)
    if (this.conversion == 114) {
        value = `_b_.repr(${value})`
    } else if (this.conversion == 115) {
        value = `_b_.str.$factory(${value})`
    } else if (this.conversion == 97) {
        value = `_b_.ascii(${value})`
    }

    if (! $B.is_none(this.format_spec)) {
        value = `$B.$call($B.$getattr(_b_.str, 'format'), '{0:' + `+
                $B.js_from_ast(this.format_spec, scopes) +
                ` + '}', ${value})`
    } else if (this.conversion == -1) {
        value = `_b_.str.$factory(${value})`
    }
    return value
}

function transform_args(scopes) {
    // Code common to FunctionDef and Lambda
    var mangle_arg = x => mangle(scopes, last_scope(scopes), x)
    var has_posonlyargs = this.args.posonlyargs.length > 0,
        _defaults = [],
        nb_defaults = this.args.defaults.length,
        positional = this.args.posonlyargs.concat(this.args.args),
        ix = positional.length - nb_defaults,
        default_names = [],
        kw_defaults = [],
        annotations
    for(let arg of positional.concat(this.args.kwonlyargs).concat(
            [this.args.vararg, this.args.kwarg])){
        if (arg && arg.annotation && arg.annotation !== _b_.None) {
            annotations = annotations || {}
            annotations[arg.arg] = arg.annotation
        }
    }
    for (var i = ix; i < positional.length; i++) {
        default_names.push(`${positional[i].arg}`)
        _defaults.push(`${positional[i].arg}: ` +
            `${$B.js_from_ast(this.args.defaults[i - ix], scopes)}`)
    }
    ix = -1
    for (let arg of this.args.kwonlyargs) {
        ix++
        if (this.args.kw_defaults[ix] === _b_.None) {
            continue
        }
        if (this.args.kw_defaults[ix] === undefined) {
            _defaults.push(`${arg.arg}: _b_.None`)
        } else {
            var v = $B.js_from_ast(this.args.kw_defaults[ix], scopes)
            _defaults.push(`${arg.arg}: ` + v)
            kw_defaults.push(`${mangle_arg(arg.arg)}: ${v}`)
        }
    }
    var kw_default_names = []
    for (var kw of this.args.kwonlyargs) {
        kw_default_names.push(`'${mangle_arg(kw.arg)}'`)
    }
    return {default_names, _defaults, positional, has_posonlyargs,
            kw_defaults, kw_default_names, annotations}
}

function type_param_in_def(tp, ref, scopes) {
    var gname = scopes[0].name,
        globals_name = make_globals_name(scopes)
    var js = ''
    var name,
        param_type = tp.constructor.$name
    if (['TypeVar', 'TypeVarTuple', 'ParamSpec'].includes(param_type) ) {
        name = tp.name
    } else {
        name = tp.name.id
    }
    bind(name, scopes)
    if (tp.bound) {
        // symtable defines a block of type 'TypeVarBoundBlock' associated
        // with tp
        var typevarscope = new Scope(name, 'typevarbound', tp)
        scopes.push(typevarscope)
        js += `function BOUND_OF_${name}() {\n` +
              `var current_frame = $B.frame_obj.frame,\n` +
              `frame = ['BOUND_OF_${name}', {}, ${JSON.stringify(gname)}, ${globals_name}]\n` +
              `$B.enter_frame(frame, __file__, ${tp.bound.lineno})\n` +
              `try {\n` +
              `var res = ${tp.bound.to_js(scopes)}\n` +
              `$B.leave_frame()\nreturn res\n` +
              `} catch (err) {\n` +
              `$B.leave_frame()\n` +
              `throw err\n}\n}\n`
        scopes.pop()
    }
    js += prefix + `var ptype = $B.module_getattr(_typing, '${param_type}')\n` +
          prefix + `locals_${ref}.${name} = ` +
              `$B.$call(ptype, '${name}', {[$B.KW]: [{infer_variance: true}]})\n` +
          prefix + `type_params.push(locals_${ref}.${name})\n` +
          prefix + `var _set_lazy_eval = $B.$getattr(ptype, '_set_lazy_eval')\n`
    if (tp.bound) {
        if (! tp.bound.elts) {
            js += `$B.$call(_set_lazy_eval, locals_${ref}.${name}, ` +
                `'__bound__', BOUND_OF_${name})\n`
        } else {
            js += `$B.$call(_set_lazy_eval, locals_${ref}.${name}, ` +
                `'__constraints__', BOUND_OF_${name})\n`
        }
    }
    return js
}


// PEP 3155: enclosing classes add 'C.', enclosing functions add
// 'f.<locals>.'; a name declared global gets a bare qualname
function lexical_qualname(name, scopes){
    var qualname = name
    for(var i = scopes.length - 1; i >= 0; i--){
        var scope = scopes[i]
        if(scope.parent){continue}
        if(scope.globals.has(name)){break}
        var in_func = scope.ast instanceof $B.ast.FunctionDef ||
                      scope.ast instanceof $B.ast.AsyncFunctionDef
        if(! in_func && ! (scope.ast instanceof $B.ast.ClassDef)){break}
        qualname = scope.name + (in_func ? '.<locals>.' : '.') + qualname
        name = scope.name
    }
    return qualname
}

$B.ast.FunctionDef.prototype.to_js = function(scopes) {
    var symtable_block = scopes.symtable.table.blocks.get(fast_id(this))
    var in_class = last_scope(scopes).ast instanceof $B.ast.ClassDef,
        is_async = this instanceof $B.ast.AsyncFunctionDef,
        arg_mangle_scope = last_scope(scopes),
        mangle_arg = x => mangle(scopes, arg_mangle_scope, x)

    if (in_class) {
        var class_scope = last_scope(scopes)
    }

    // scope for name resolution: first scope above current scope that is not
    // a class
    let enclosing_scope = get_enclosing_scope(scopes)

    // bind function name in function enclosing scope
    var func_name_scope = bind(this.name, scopes)

    var gname = scopes[0].name,
        globals_name = make_globals_name(scopes)

    var decorators = [],
        decorated = false,
        decs_declare = this.decorator_list.length > 0 ?
                           prefix + '// declare decorators\n' : ''

    // evaluate decorator in enclosing scope
    for (let dec of this.decorator_list) {
        decorated = true
        var dec_id = 'decorator' + make_id()
        decorators.push(dec_id)
        decs_declare += prefix + `$B.set_lineno(frame, ${dec.lineno})\n`
        decs_declare += prefix + `var ${dec_id} = ${$B.js_from_ast(dec, scopes)}\n`
    }

    // Detect doc string
    var docstring = extract_docstring(this, scopes)

    // Parse args
    var parsed_args = transform_args.bind(this)(scopes),
        positional = parsed_args.positional,
        kw_defaults = parsed_args.kw_defaults,
        kw_default_names = parsed_args.kw_default_names

    var defaults = this.args.defaults.length == 0 ? '_b_.None' :
            `[${this.args.defaults.map(x => x.to_js(scopes))}]`
    kw_defaults = kw_default_names.length == 0 ? '_b_.None' :
            `{${kw_defaults.join(', ')}}`

    var id = make_id(),
        name2 = this.name + id

    // Type params (PEP 695)
    var has_type_params = this.type_params.length > 0,
        type_params = ''

    if (has_type_params) {
        // create a scope for type params
        check_type_params(this)
        var tp_name = `type_params_${name2}`
        var type_params_scope = new Scope(tp_name, 'type_params',
            this.type_params)
        scopes.push(type_params_scope)
        var type_params_ref = qualified_scope_name(scopes, type_params_scope)

        var type_params_func = `function TYPE_PARAMS_OF_${name2}() {\n`

        // generate code to store type params in the scope namespace
        type_params = prefix + `$B.import('_typing')\n` +
              prefix + `var _typing = $B.imported._typing\n` +
              prefix + `var locals_${type_params_ref} = $B.empty_dict(),\n` +
              prefix + tab + tab + `locals = locals_${type_params_ref},\n` +
              prefix + tab + tab + `frame = ['${type_params_ref}', locals, ${JSON.stringify(gname)}, ${globals_name}],\n` +
              prefix + tab + tab + `type_params = []\n` +
              prefix + `$B.enter_frame(frame, ${JSON.stringify(scopes.filename)}, ${this.lineno})\n`
        for (var item of this.type_params) {
            type_params += type_param_in_def(item, type_params_ref, scopes)
        }
        type_params_func += type_params
    }

    var func_scope = new Scope(this.name, 'def', this)
    scopes.push(func_scope)

    // __class__ is a free variable of a function that names super or
    // __class__, itself or in a function nested in it. A method binds it
    // before its body is compiled, so that a nested function finds it there
    var class_cell = in_class &&
            $B.str_dict_contains(symtable_block.symbols, '__class__') &&
            (($B.str_dict_get(symtable_block.symbols, '__class__') >>
                SF.SCOPE_OFF) & SF.SCOPE_MASK) == SF.FREE
    if (class_cell) {
        bind("__class__", scopes)
    }

    var args = positional.concat(this.args.kwonlyargs),
        slots = [],
        arg_names = []
    for (let arg of args) {
        slots.push(arg.arg + ': null')
        // bind argument in function scope
        bind(arg.arg, scopes)
    }
    for (let arg of this.args.posonlyargs) {
        arg_names.push(`'${mangle_arg(arg.arg)}'`)
    }

    for (let arg of this.args.args.concat(this.args.kwonlyargs)) {
        arg_names.push(`'${mangle_arg(arg.arg)}'`)
    }
    let vararg = this.args.vararg ?? _b_.None
    if (vararg !== _b_.None) {
        bind(mangle_arg(vararg.arg), scopes)
    }
    let kwarg = this.args.kwarg ?? _b_.None
    if (kwarg !== _b_.None) {
        bind(mangle_arg(kwarg.arg), scopes)
    }

    var is_generator = symtable_block.generator

    // process body first to detect possible "yield"s
    var function_body
    indent(is_generator ? 3 : 2)

    if (this.$is_lambda) {
        var _return = new $B.ast.Return(this.body)
        copy_position(_return, this.body)
        var body = [_return]
        function_body = add_body(body, scopes)
    } else {
        function_body = add_body(this.body, scopes)
    }
    dedent(is_generator ? 3 : 2)

    var parse_args = [name2]

    var js = prefix + `$B.set_lineno(frame, ${this.lineno})\n` + prefix

    if (is_async && ! is_generator) {
        js += 'async '
    }

    if (vararg === _b_.None && kwarg === _b_.None) {
        js += `function ${name2}(${positional.map(x => '_' + x.arg).join(', ')}) {\n`
    } else {
        js += `function ${name2}() {\n`
    }

    indent()

    if (is_generator) {
        // mark the calling frame, if there is one, as having a generator
        js += prefix + 'if ($B.frame_obj) { $B.frame_obj.frame.$has_generators = true }\n'
    }
    var locals_name = make_scope_name(scopes, func_scope)
    js += prefix + `var locals\n`

    parse_args.push('arguments')

    var args_vararg = vararg === _b_.None ? 'null' :
                      "'" + mangle_arg(vararg.arg) + "'",
        args_kwarg = kwarg === _b_.None ? 'null':
                     "'" + mangle_arg(kwarg.arg) + "'"

    if(positional.length == 0 && slots.length == 0 &&
            vararg === _b_.None &&
            kwarg === _b_.None){
        js += prefix + `var ${locals_name} = locals = $B.empty_dict();\n`
        // generate error message
        js += prefix + `if (arguments.length !== 0) {\n` +
              prefix + tab + `$B.args_parser(${name2}, arguments)\n` +
              prefix + `}\n`
    }else if(vararg === _b_.None &&
             kwarg === _b_.None &&
             this.args.posonlyargs.length == 0 &&
             defaults === '_b_.None' &&
             kw_defaults === '_b_.None'){
         js += prefix + `if(arguments.length == ${positional.length} && ` +
                   `! _${positional[positional.length -1].arg}?.[$B.KW]){\n` +
               prefix + tab + `var ${locals_name} = locals = ` +
                   `{${positional.map(x => x.arg + ': _' + x.arg).join(', ')}}\n` +
               prefix + `} else {\n` +
               prefix + tab + `var ${locals_name} = locals = ` +
                   `$B.args_parser(${name2}, arguments)\n` +
               prefix + `}\n`
    } else {
        js += prefix + `var ${locals_name} = locals = ` +
              `$B.args_parser(${name2}, arguments)\n`
    }

    // Fixes #2855: closure free variables are not keys of the function's
    // locals object; define them as live getters on it so locals() and
    // bare eval()/exec() see them
    var free_idents = []
    for (var [ident, flag] of Object.entries(symtable_block.symbols)) {
        if (((flag >> SF.SCOPE_OFF) & SF.SCOPE_MASK) == SF.FREE &&
                ! (class_cell && ident == '__class__')) {
            free_idents.push(ident)
        }
    }
    for (var free_ident of free_idents) {
        var free_scope = name_scope(free_ident, scopes)
        if (free_scope.found) {
            var free_ns = make_scope_name(scopes, free_scope.found)
            // the no-op setter mirrors CPython: a write through bare
            // eval() goes to the f_locals snapshot and is discarded
            js += prefix + `Object.defineProperty(locals, '${free_ident}', ` +
                  `{get: function(){return ${free_ns}.${free_ident}}, ` +
                  `set: function(){}, ` +
                  `enumerable: true, configurable: true})\n`
        }
    }

    let enclosing_frame_name = make_frame_name(scopes, enclosing_scope)

    js += prefix + `var frame = ["${this.$is_lambda ? '<lambda>': this.name}", ` +
          `locals, ${JSON.stringify(gname)}, ${globals_name}, ${name2}]\n` +
          prefix + `let ${make_frame_name(scopes, func_scope)} = frame\n` +
          prefix + `frame.enclosing = ${enclosing_frame_name}\n` +
          prefix + `$B.enter_frame(frame, __file__, ${this.lineno})\n`

    if (func_scope.positions) {
        js += prefix + `frame.positions = [${func_scope.positions}]\n`
    }

    if (func_scope.needs_stack_length) {
        js += prefix + `var stack_length = $B.count_frames()\n`
    }

    if (func_scope.needs_frames || is_async) {
        js += prefix + `var _frame_obj = $B.frame_obj\n`
    }

    if (is_async) {
        js += prefix + 'frame.$async = true\n'
    }

    if (is_generator) {
        js += prefix + `locals.$is_generator = true\n`
        if (is_async) {
            js += prefix + `var gen_${id} = async function*(){\n`
        } else {
            js += prefix + `var gen_${id} = function*(){\n`
        }
        indent()
    }
    js += prefix + `try {\n`
    indent()
    js += prefix + `$B.js_this = this\n`
    if (class_cell) {
        // Set local name "__class__"
        var ix = scopes.indexOf(class_scope),
            parent = scopes[ix - 1]

        var scope_ref = make_scope_name(scopes, parent),
            class_ref = class_scope.name, // XXX qualname
            refs = class_ref.split('.').map(x => `'${x}'`)
        js += prefix + `locals.ob_type =  locals.__class__ = ` +
                  `$B.get_method_class(${name2}, ${scope_ref}, "${class_ref}", [${refs}])\n`
    }

    js += function_body + '\n'

    if ((! this.$is_lambda) && ! ($B.last(this.body) instanceof $B.ast.Return)) {
        // add an explicit "return None"
        js += prefix + 'return $B.trace_return_and_leave(frame, _b_.None)\n'
    }

    dedent()
    js += prefix + `} catch (err) {\n`
    indent()

    if (func_scope.needs_frames) {
        js += prefix + `$B.set_exc_and_trace(frame, err)\n` +
              `$B.leave_frame()\n` +
              `throw err\n`
    } else {
        js += prefix + `$B.set_exc_and_leave(frame, err)\n`
    }
    dedent()
    js += prefix + `}\n`
    dedent()
    js += prefix + `}`

    if (is_generator) {
        js += '\n' + prefix + `gen_${id} = `
        if (is_async) {
            js += `$B.async_generator.$factory(`
        } else {
            js += `$B.generator.$factory(`
        }
        js += `gen_${id}, '${this.name}')\n`
        js += prefix + `var _gen_${id} = gen_${id}()\n` +
              prefix + `_gen_${id}.$frame = frame\n` +
              prefix + `$B.leave_frame()\n` +
              prefix + `return _gen_${id}\n` // close gen
        dedent()
        js += prefix + '}\n'
    } else {
        js += '\n'
    }

    scopes.pop()

    var qualname = lexical_qualname(this.$is_lambda ? '<lambda>' : this.name,
        scopes)

    // Flags
    var flags = $B.COMPILER_FLAGS.OPTIMIZED | $B.COMPILER_FLAGS.NEWLOCALS
    if (! $B.is_none(this.args.vararg)) {
        flags |= $B.COMPILER_FLAGS.VARARGS
    }
    if (! $B.is_none(this.args.kwarg)) {
        flags |= $B.COMPILER_FLAGS.VARKEYWORDS
    }
    if (is_generator) {
        flags |= $B.COMPILER_FLAGS.GENERATOR
    }
    if (is_async) {
        flags |= $B.COMPILER_FLAGS.COROUTINE
    }

    var parameters = [],
        locals = []

    var free_vars = free_idents.map(x => `'${x}'`)
    for (var [ident, flag] of Object.entries(symtable_block.symbols)) {
        if (flag & SF.DEF_PARAM) {
            parameters.push(`'${ident}'`)
        } else if (flag & SF.DEF_LOCAL) {
            locals.push(`'${ident}'`)
        }
    }
    var varnames = parameters.concat(locals)
    // Set attribute $is_func to distinguish Brython functions from JS
    // Used in py_dom.js / DOMNode.__getattribute__
    if (in_class) {
        js += prefix + `${name2}.$is_method = true\n`
    }

    var anns,
        anns_values,
        anns_strings,
        postponed
    if (this.returns || parsed_args.annotations) {
        var features = scopes.symtable.table.future.features,
            postponed = features & $B.CO_FUTURE_ANNOTATIONS
        if (postponed) {
            // PEP 563
            var src = scopes.src
            if (src === undefined) {
                console.log('no src, filename', scopes)
            }
        }
        var ann_items_values = []
        var ann_items_strings = []
        if (parsed_args.annotations) {
            for (var arg_ann in parsed_args.annotations) {
                var ann_ast = parsed_args.annotations[arg_ann]
                if (in_class) {
                    arg_ann = mangle(scopes, class_scope, arg_ann)
                }
                var ann_str = annotation_to_str(ann_ast, scopes)
                ann_items_strings.push(`['${arg_ann}', '${ann_str}']`)
                var value = ann_ast.to_js(scopes)
                ann_items_values.push(`['${arg_ann}', ${value}]`)
            }
        }
        if (this.returns && this.returns !== _b_.None) {
            var ann_str = annotation_to_str(this.returns, scopes)
            ann_items_strings.push(`['return', '${ann_str}']`)
            var ann_value
            if (scopes.postpone_annotations) {
                ann_value = `'${annotation_to_str(this.returns, scopes)}'`
            } else {
                ann_value = this.returns.to_js(scopes)
            }
            ann_items_values.push(`['return', ${ann_value}]`)
        }
        anns_values = `[${ann_items_values.join(', ')}]`
        anns_strings = `[${ann_items_strings.join(', ')}]`
        anns = ann_items_values.length > 0
    } else {
        anns = false
    }

    var annotations = postponed ? anns_strings : 'false'

    // Set admin infos
    js += prefix + `${name2}.$function_infos = [` +
        `${JSON.stringify(gname)}, ` +
        `'${this.$is_lambda ? '<lambda>': this.name}', ` +
        `'${qualname}', ` +
        `__file__, ` +
        `${defaults}, ` +
        `${kw_defaults}, ` +
        `${docstring}, ` +
        `[${arg_names}], ` +
        `${args_vararg}, ` +
        `${args_kwarg},\n` +
        // make f.__code__
        prefix + tab + `${positional.length}, ` +
        `${this.lineno}, ` +
        `${flags}, ` +
        `[${free_vars}], ` +
        `${this.args.kwonlyargs.length}, ` +
        `${this.args.posonlyargs.length}, ` +
        `[${varnames}], ` +
        `${annotations}, ` +
        `${has_type_params ? 'type_params' : '[]'}, frame]\n`
    js += prefix + `$B.set_func_attrs(${name2}, frame, ${JSON.stringify(gname)})\n`
    js += prefix + `${name2}.ob_type = $B.function\n`

    if (anns && ! postponed) {
        //var annotate_scope = new Scope('__annotate__', 'def', this)
        //scopes.push(func_scope)
        var inum = add_to_positions(scopes, this)
        js += prefix + `${name2}.__annotate__ = function(format) {\n`
        indent()
        js += prefix + `var locals = {format}\n` +
              prefix + `var frame = ['__annotate__', locals, ${JSON.stringify(gname)}, ${globals_name}]\n` +
              prefix + `$B.enter_frame(frame, __file__, ${this.lineno})\n` +
              prefix + `frame.positions = $B.frame_obj.prev.frame.positions\n` +
              prefix + `frame.positions.push([${this.lineno}, ${this.end_lineno}, ${this.col_offset}, ${this.end_col_offset}])\n` +
              prefix + 'try {\n'
        indent()
        js += prefix + `if (format == 1 || format == 2) {\n` +
              prefix + tab + `var res = _b_.dict.$literal(${anns_values})\n` +
              prefix + tab + `return $B.trace_return_and_leave(frame, res)\n` +
              prefix + '}\n' +
              prefix + `frame.inum = 2 * frame.positions.length - 1\n` +
              prefix + `$B.RAISE(_b_.NotImplementedError, '')\n`
        dedent()
        js += prefix + `} catch (err) {\n`
        indent()
        js += prefix + `$B.set_exc_and_leave(frame, err)\n`
        dedent()
        js += prefix + '}\n'
        dedent()
        js += prefix + `}\n`
        // scopes.pop()
    } else {
        js += prefix + `${name2}.__annotate__ = _b_.None\n`
    }

    if (is_async && ! is_generator) {
        js += prefix + `${name2} = $B.make_async(${name2})\n`
    }

    var mangled = mangle(scopes, func_name_scope, this.name),
        scope_name = make_scope_name(scopes, func_name_scope),
        func_ref

    if (this.$is_lambda) {
        // A lambda binds no name: the expression is the function itself, so
        // nothing is added to the namespace that globals() or locals() read
        this.$js_name = name2
    } else if (decorated) {
        func_ref = `decorated${make_id()}`
        js += prefix + `var ${func_ref} = ${name2}\n`
    } else {
        js += prefix + `${scope_name}.${mangled} = ${name2}\n`
    }

    if (has_type_params) {
        scopes.pop()
    }

    if (decorated && ! has_type_params) {
        js += prefix + `${scope_name}.${mangled} = `
        let decorate = func_ref
        for (let dec of decorators.reverse()) {
            decorate = `$B.$call(${dec}, ${decorate})`
        }
        js += decorate
    }

    if (has_type_params) {
        // complete function TYPE_PARAMS_OF_func()
        type_params_func += '\n' + js + '\n' +
            `${name2}.__type_params__ = $B.fast_tuple(type_params)\n` +
            `$B.leave_frame()\n` +
            `return ${name2}\n}\n`

        js = type_params_func
        if (decorated) {
            // decorate outside of TYPE_PARAMS_OF_
            js += `var ${func_ref} = TYPE_PARAMS_OF_${name2}()\n` +
                `${make_scope_name(scopes, func_name_scope)}.${mangled} = `
            let decorate = func_ref
            for (let dec of decorators.reverse()) {
                decorate = `$B.$call(${dec}, ${decorate})`
            }
            js += decorate
        } else {
            js += `var locals_${type_params_ref} = TYPE_PARAMS_OF_${name2}()\n`
        }
    }
    js = decs_declare + js
    return js
}

$B.ast.FunctionDef.prototype._check = function() {
    for (var arg of this.args.args) {
        if (arg instanceof $B.ast.arg) {
            if (arg.arg == '__debug__') {
                compiler_error(arg, 'cannot assign to __debug__')
            }
        }
    }
    for (var arg of this.args.kwonlyargs) {
        if (arg instanceof $B.ast.arg) {
            if (arg.arg == '__debug__') {
                compiler_error(arg, 'cannot assign to __debug__')
            }
        }
    }
    if (this.args.kwarg && this.args.kwarg.arg == '__debug__') {
        compiler_error(this.args.kwarg, 'cannot assign to __debug__')
    }
}

function genexpr_iterator(genexpr, scopes, comp, head, outmost_expr) {
    // A generator expression without "await" is a Javascript iterator, not a
    // Javascript generator: its "for" clauses are levels, each with the
    // iterator it is on. send() puts its frame on the stack while it runs
    var id = comp.id,
        clauses = genexpr.generators,
        last = clauses.length - 1
    var js = prefix + `var iterators_${id} = [],\n` +
             prefix + tab + tab + `level_${id} = 0\n` +
             loop_turns(id) +
             prefix + `var gen${id} = $B.generator.$iterator(function() {\n`
    indent()
    // a trace function sees a "call" each time the generator resumes
    js += prefix + `if ($B.tracefunc !== _b_.None) {\n` +
          prefix + tab + `$B.enter_frame(frame, __file__, ${genexpr.lineno})\n` +
          prefix + `}\n` +
          prefix + `if (iterators_${id}.length == 0) {\n` +
          prefix + tab + `iterators_${id}.push($B.make_js_iterator(locals['.0'], frame, ${genexpr.lineno}))\n` +
          prefix + `}\n` +
          prefix + `while (true) {\n`
    indent()
    js += loop_check(id) +
          prefix + `var next_${id} = iterators_${id}[level_${id}].next()\n` +
          prefix + `if (next_${id}.done) {\n` +
          prefix + tab + `if (level_${id} == 0) {\n` +
          prefix + tab + tab + `return next_${id}\n` +
          prefix + tab + `}\n` +
          prefix + tab + `level_${id}--\n` +
          prefix + tab + `continue\n` +
          prefix + `}\n` +
          prefix + `switch (level_${id}) {\n`
    for (var [level, clause] of clauses.entries()) {
        js += prefix + tab + `case ${level}:\n`
        indent(2)
        // assign result of iteration to target
        js += prefix + `var item_${id} = next_${id}.value\n`
        var name = new $B.ast.Name(`item_${id}`, new $B.ast.Load())
        copy_position(name, level == 0 ? clause.iter : clause.target)
        name.to_js = function() {return `item_${id}`}
        var assign = new $B.ast.Assign([clause.target], name)
        if (level == 0) {
            assign.lineno = genexpr.lineno
        } else {
            copy_position(assign, clause.target)
        }
        js += assign.to_js(scopes) + '\n'
        for (let _if of clause.ifs) {
            js += prefix + `if (! $B.$bool(${$B.js_from_ast(_if, scopes)})) {\n` +
                  prefix + tab + `continue\n` +
                  prefix + `}\n`
        }
        if (level < last) {
            var next_clause = clauses[level + 1]
            js += prefix + `iterators_${id}[++level_${id}] = $B.make_js_iterator(` +
                      `${$B.js_from_ast(next_clause.iter, scopes)}, frame, ${next_clause.lineno})\n` +
                  prefix + `continue\n`
        } else {
            js += prefix + `return {done: false, value: ${$B.js_from_ast(genexpr.elt, scopes)}}\n`
        }
        dedent(2)
    }
    js += prefix + `}\n`
    dedent()
    js += prefix + `}\n`
    dedent()
    js += prefix + `}, "<genexpr>")\n` +
          prefix + `gen${id}.$frame = frame\n`

    scopes.pop()
    var func = `${head}\n${js}\n` + prefix + `return gen${id}`
    dedent()
    return prefix + `(function(expr) {\n${func}\n` +
           prefix + `})(${outmost_expr})\n`
}

$B.ast.GeneratorExp.prototype.to_js = function(scopes) {
    var id = make_id(),
        symtable_block = scopes.symtable.table.blocks.get(fast_id(this)),
        varnames = symtable_block.varnames.map(x => `"${x}"`)

    var first_for = this.generators[0],
        // outmost expression is evaluated in enclosing scope
        outmost_expr = $B.js_from_ast(first_for.iter, scopes),
        nb_paren = 1

    var comp_scope = new Scope(`genexpr_${id}`, 'comprehension', this)
    scopes.push(comp_scope)

    var comp = {ast:this, id, type: 'genexpr', varnames,
                module_name: scopes[0].name,
                locals_name: make_scope_name(scopes),
                frame_name: make_frame_name(scopes),
                globals_name: make_globals_name(scopes),
                as_iterator: ! symtable_block.coroutine &&
                             ! (this.elt instanceof $B.ast.Starred)}

    indent()
    var head = init_comprehension(comp, scopes)

    // the free variables of the expression are keys of its locals, as in a
    // function
    for (var [ident, flag] of Object.entries(symtable_block.symbols)) {
        if (((flag >> SF.SCOPE_OFF) & SF.SCOPE_MASK) == SF.FREE) {
            var free_scope = name_scope(ident, scopes)
            if (free_scope.found) {
                head += prefix + `Object.defineProperty(locals, '${ident}', ` +
                    `{get: function(){return ` +
                    `${make_scope_name(scopes, free_scope.found)}.${ident}}, ` +
                    `set: function(){}, enumerable: true, configurable: true})\n`
            }
        }
    }

    if (comp.as_iterator) {
        return genexpr_iterator(this, scopes, comp, head, outmost_expr)
    }

    var js = prefix + `var gen${id} = $B.generator.$factory(${has_await ? 'async ' : ''}function*(expr){\n`

    // special case for first generator
    var first = this.generators[0]
    indent()
    js += prefix + `$B.enter_frame(frame, __file__, ${this.lineno})\n` +
          prefix + `var next_func_${id} = $B.make_js_iterator(expr, frame, ${this.lineno})\n` +
          loop_turns(id) +
          prefix + `for (var next_${id} of next_func_${id}) {\n`
    indent()
    js += loop_check(id) +
          prefix + `$B.enter_frame(frame, __file__, ${this.lineno})\n`
    // assign result of iteration to target
    var name = new $B.ast.Name(`next_${id}`, new $B.ast.Load())
    copy_position(name, first_for.iter)
    name.to_js = function() {return `next_${id}`}
    var assign = new $B.ast.Assign([first.target], name)
    assign.lineno = this.lineno
    js += assign.to_js(scopes) + '\n'

    for (let _if of first.ifs) {
        nb_paren++
        js += prefix + `if ($B.$bool(${$B.js_from_ast(_if, scopes)})) {\n`
        indent()
    }

    for (var comprehension of this.generators.slice(1)) {
        js += comprehension.to_js(scopes)
        nb_paren++
        for (let _if of comprehension.ifs) {
            nb_paren++
        }
    }

    dedent(2)

    // Translate element. This must be done after translating comprehensions
    // so that target names are bound
    var elt
    if(this.elt instanceof $B.ast.Starred){
        elt = $B.js_from_ast(this.elt.value, scopes)
    }else{
        elt = $B.js_from_ast(this.elt, scopes)
    }
    var has_await = comp_scope.has_await

    // If the element has an "await", attribute has_await is set to the scope
    // Use it to make the function aync or not
    dedent()

    indent(3)

    js += has_await ? prefix + 'var save_frame_obj = $B.frame_obj;\n' : ''
    js += prefix + `try{\n`
    indent()
    if(this.elt instanceof $B.ast.Starred){
        js += prefix + `for(var item_${id} of $B.make_js_iterator(${elt})){\n`
        indent()
        js += prefix + `yield item_${id}\n`
        dedent()
        js += prefix + '}\n'
    }else{
        js += prefix + `yield ${elt}\n`
    }
    dedent()
    js += prefix + `}catch(err){\n` +
          (has_await ? prefix + tab + '$B.restore_frame_obj(save_frame_obj, locals)\n' : '') +
          prefix + tab + `$B.leave_frame()\n` +
          prefix + tab + `throw err\n` +
          prefix + `}\n`
    dedent()
    js += (has_await ? prefix +'\n$B.restore_frame_obj(save_frame_obj, locals);' : '')

    for (var i = 0; i < nb_paren - 1; i++) {
        js += prefix + '}\n'
        dedent()
    }
    js += prefix + '$B.leave_frame()\n'
    dedent()
    js += prefix + '}\n'
    js += prefix + '$B.leave_frame()\n'
    js += prefix + '}, "<genexpr>")(locals[".0"])\n'

    scopes.pop()
    var func = `${head}\n${js}\n` + prefix + `return gen${id}`
    dedent()
    return prefix + `(function(expr) {\n${func}\n` +
           prefix + `})(${outmost_expr})\n`
}

$B.ast.Global.prototype.to_js = function(scopes) {
    var scope = last_scope(scopes)
    for (var name of this.names) {
        scope.globals.add(name)
    }
    return ''
}

$B.ast.If.prototype.to_js = function(scopes) {
    // Create a new scope with the same name to avoid binding in the enclosing
    // scope.
    var js = prefix + `if($B.set_lineno(frame, ${this.lineno}) && `
    if (this.test instanceof $B.ast.BoolOp) {
        this.test.$dont_evaluate = true
        js += `${$B.js_from_ast(this.test, scopes)}){\n`
    } else {
        js += `$B.$bool(${$B.js_from_ast(this.test, scopes)})){\n`
    }
    indent()
    js += add_body(this.body, scopes) + '\n'
    dedent()
    js += prefix +'}'
    if (this.orelse.length > 0) {
        if (this.orelse[0] instanceof $B.ast.If && this.orelse.length == 1) {
            js += 'else ' + $B.js_from_ast(this.orelse[0], scopes).trimLeft()
            indent()
            js += add_body(this.orelse.slice(1), scopes)
            dedent()
        } else {
            js += 'else{\n'
            indent()
            js += add_body(this.orelse, scopes)
            dedent()
            js += '\n' + prefix + '}'
        }
    }
    return js
}

$B.ast.IfExp.prototype.to_js = function(scopes) {
    return '($B.$bool(' + $B.js_from_ast(this.test, scopes) + ') ? ' +
        $B.js_from_ast(this.body, scopes) + ': ' +
        $B.js_from_ast(this.orelse, scopes) + ')'
}

$B.ast.Import.prototype.to_js = function(scopes) {
    var js = prefix + `$B.set_lineno(frame, ${this.lineno})\n`
    var inum = add_to_positions(scopes, this)
    let importer = this.is_lazy ? '_lazy_import' : 'import'
    for (var alias of this.names) {
        js += prefix + `$B.${importer}("${alias.name}", [], `
        if (alias.asname && alias.asname !== _b_.None) {
            var binding_scope = bind(alias.asname, scopes)
            var scope_name = make_scope_name(scopes, binding_scope)
            js += `{'${alias.name}': [${scope_name}, '${alias.asname}']}, `
        } else {
            js += '{}, '
            var binding_scope = bind(alias.name, scopes)
            var scope_name = make_scope_name(scopes, binding_scope)
        }
        var parts = alias.name.split('.')
        for (var i = 0; i < parts.length; i++) {
            scopes.imports[parts.slice(0, i + 1).join(".")] = true
        }

        js += `${scope_name}, ${inum})\n`
    }

    return js.trimRight()
}

$B.ast.ImportFrom.prototype.to_js = function(scopes) {
    let can_be_lazy = true

    for (let i = scopes.length - 1; i > 0; i--) {
        if (scopes[i].type == 'try') {
            can_be_lazy = false
            break
        }
    }
    let inum = add_to_positions(scopes, this)
    /*
    let js = prefix + `$B.set_lineno(frame, ${this.lineno})\n`
    for (let name of this.names) {
        js += prefix + `$B.$import_from("${this.module || ''}", ` +
            `'${name.name}', `
    */
    can_be_lazy = false // XXX reset when bugs are fixed

    // lazy import by default, except in scope where it can't
    let import_func = can_be_lazy ? 'lazy_import_from' : '$import_from'

    // test case "from X import *"
    let import_star = this.names.length == 1 && this.names[0].name == '*'

    if (import_star) {
        // Import cannot be lazy in this case
        import_func = '$import_from'
        // Mark scope as "blurred" by the presence of "from X import *"
        // Used in name resolution
        last_scope(scopes).blurred = true
    }

    let js = prefix + `$B.set_lineno(frame, ${this.lineno})\n`
    // module and asname are optional fields: they may be undefined (ast
    // generated by the parser) or _b_.None (ast converted from a Python
    // object by $B.ast_py_to_js). Cf. issue #3019
    let module = $B.is_none(this.module) ? '' : this.module
    for (let name of this.names) {
        js += prefix + `$B.$import_from("${module}", ` +
            `'${name.name}', `
        if (! $B.is_none(name.asname)) {
            // the alias might have been declared global...
            var binding_scope = bind(name.asname, scopes)
            var scope_name = make_scope_name(scopes, binding_scope)
            js += `{${name.name}: [${scope_name}, '${name.asname}']}`
        } else {
            js += `{}`
        }
        js += `, ${this.level}, locals, ${inum})\n`
    }
    js = js.trimRight()

    for (var alias of this.names) {
        if ($B.is_none(alias.asname)) {
            bind(alias.name, scopes)
        }
    }
    return js
}

$B.ast.ImportFrom.prototype._check = function(scopes){
    if (this.module === '__future__') {
        if (! ($B.last(scopes).ast instanceof $B.ast.Module)) {
            compiler_error(this,
                'from __future__ imports must occur at the beginning of the file',
                $B.last(this.names))
        }
        if (this.is_lazy) {
            compiler_error(this, 'lazy from __future__ import is not allowed')
        }
    }
    for (let i = scopes.length - 1; i > 0; i--) {
        if (scopes[i].type == 'try') {
            if (this.is_lazy) {
                compiler_error(this,
                    'lazy from ... import not allowed inside try/except blocks'
                )
            }
            break
        }
    }

}

$B.ast.Interactive.prototype.to_js = function(scopes) {
    mark_parents(this)
    // create top scope
    var name = init_scopes.bind(this)('module', scopes)

    var module_id = name,
        global_name = make_scope_name(scopes),
        mod_name = module_name(scopes)

    var js = `// Javascript code generated from ast\n` +
             `var $B = __BRYTHON__,\n_b_ = $B.builtins,\n`

    js += `${global_name} = {}, // $B.imported["${mod_name}"],\n` +
          `locals = ${global_name},\n` +
          `frame = ["${module_id}", locals, "${module_id}", locals]`

    js += `\nvar __file__ = '${scopes.filename ?? "<string>"}'\n` +
          `locals.__name__ = '${name}'\n` +
          `locals.__doc__ = ${extract_docstring(this, scopes)}\n`

    if (! scopes.imported) {
          js += `locals.__annotations__ = locals.__annotations__ || $B.empty_dict()\n`
    }


        // for exec(), frame is put on top of the stack inside
        // py_builtin_functions.js / $$eval()

    js += `$B.enter_frame(frame, __file__, 1)\n`
    js += '\nvar _frame_obj = $B.frame_obj\n'
    js += 'var stack_length = $B.count_frames()\n'

    js += `try {\n` +
              add_body(this.body, scopes) + '\n' +
              `$B.leave_frame({locals, value: _b_.None})\n` +
          `} catch (err) {\n` +
              `$B.set_exc_and_trace(frame, err)\n` +
              `$B.leave_frame({locals, value: _b_.None})\n` +
              'throw err\n' +
          `}`
    scopes.pop()

    console.log('Interactive', js)
    return js
}

$B.ast.Interpolation.prototype.to_js = function(scopes) {
    var conversion = this.conversion == - 1 ? "_b_.None" : `'${this.conversion}'`
    return `[${this.value.to_js(scopes)}, ${JSON.stringify(this.str)}, ` +
        `${conversion}, ` +
        `${this.format_spec ? $B.js_from_ast(this.format_spec, scopes) : "''"}]`
}

$B.ast.JoinedStr.prototype.to_js = function(scopes) {
    var items = this.values.map(s => $B.js_from_ast(s, scopes))
    if (items.length == 0) {
        return "''"
    }
    // Re-box with $B.String (like str.sq_concat): joining with JS '+' drops the
    // surrogate marking of an astral codepoint, so len() / indexing would treat
    // it as 2 characters.
    return '$B.String(' + items.join(' + ') + ')'
}

$B.ast.Lambda.prototype.to_js = function(scopes) {
    // Reuse FunctionDef, with a specific name
    var id = make_id(),
        name = 'lambda_' + $B.lambda_magic + '_' + id
    var f = new $B.ast.FunctionDef(name, this.args, this.body, [])
    f.lineno = this.lineno
    f[$B.ID] = fast_id(this) // FunctionDef accesses symtable through id
    f.$is_lambda = true
    indent()
    var js = f.to_js(scopes)
    js = `(function() {\n${js}\n` +
        prefix + `return ${f.$js_name}\n`
    dedent()
    return js + prefix + `})()`
}

function list_or_tuple_to_js(func, scopes) {
    if (this.elts.filter(x => x instanceof $B.ast.Starred).length > 0) {
        var parts = [],
            simple = []
        for (var elt of this.elts) {
            if (elt instanceof $B.ast.Starred) {
                elt.$handled = true
                parts.push(`[${simple.join(', ')}]`)
                simple = []
                parts.push(`_b_.list.$factory(${$B.js_from_ast(elt, scopes)})`)
            } else {
                simple.push($B.js_from_ast(elt, scopes))
            }
        }
        if (simple.length > 0) {
            parts.push(`[${simple.join(', ')}]`)
        }
        var js = parts[0]
        for (var part of parts.slice(1)) {
            js += `.concat(${part})`
        }
        return `${func}(${js})`
    }

    var elts = this.elts.map(x => $B.js_from_ast(x, scopes))
    return `${func}([${elts.join(', ')}])`
}

$B.ast.List.prototype.to_js = function(scopes) {
    return list_or_tuple_to_js.bind(this)('$B.$list', scopes)
}

$B.ast.ListComp.prototype.to_js = function(scopes) {
    compiler_check(this)
    return make_comp.bind(this)(scopes)
}

$B.ast.match_case.prototype.to_js = function(scopes) {
    var js = `($B.set_lineno(frame, ${this.lineno}) && ` +
             `$B.pattern_match(subject, {` +
             `${$B.js_from_ast(this.pattern, scopes)}})`
    if (! $B.is_none(this.guard)) {
        js += ` && $B.$bool(${$B.js_from_ast(this.guard, scopes)})`
    }
    js += `){\n`
    indent()
    js += add_body(this.body, scopes) + '\n'
    dedent()
    js += prefix + '}'

    return js
}

function is_irrefutable(pattern) {
    switch (pattern.constructor) {
        case $B.ast.MatchAs:
            if ($B.is_none(pattern.pattern)) {
                return pattern
            } else {
                return is_irrefutable(pattern.pattern)
            }
        case $B.ast.MatchOr:
            for (var i = 0; i < pattern.patterns.length; i++) {
                if (is_irrefutable(pattern.patterns[i])) {
                    if (i == pattern.patterns.length - 1) {
                        // Only the last alt in a MatchOr may be irrefutable
                        return pattern
                    }
                    // Otherwise it's a SyntaxError
                    irrefutable_error(pattern.patterns[i])
                }
            }
            break
    }
}

function irrefutable_error(pattern) {
    var msg = $B.is_none(pattern.name) ? 'wildcard' : `name capture '${pattern.name}'`
    msg +=  ' makes remaining patterns unreachable'
    compiler_error(pattern, msg)
}

function pattern_bindings(pattern) {
    let bindings = []
    switch (pattern.constructor) {
        case $B.ast.MatchSequence:
        case $B.ast.MatchMapping:
            if (! $B.is_none(pattern.rest)) {
                bindings.push(pattern.rest)
            }
        case $B.ast.MatchClass:
            for (let p of [...pattern.patterns, ...(pattern?.kwd_patterns ?? [])]) {
                bindings = bindings.concat(pattern_bindings(p))
            }
            break
        case $B.ast.MatchStar:
        case $B.ast.MatchAs:
            if (! $B.is_none(pattern.name)) {
                bindings.push(pattern.name)
            }
            break
        case $B.ast.MatchOr:
            bindings = pattern_bindings(pattern.patterns[0])
            let err_msg = 'alternative patterns bind different names'
            for (var i = 1; i < pattern.patterns.length; i++) {
                let _bindings = pattern_bindings(pattern.patterns[i])
                if (_bindings.length !== bindings.length || !bindings.every((_, j) => bindings[j] === _bindings[j])) {
                    compiler_error(pattern, err_msg)
                }
            }
            break
    }
    return bindings.sort()
}

$B.ast.Match.prototype.to_js = function(scopes) {
    var irrefutable
    var js = prefix + `var subject = ${$B.js_from_ast(this.subject, scopes)}\n`,
        first = true
    for (var _case of this.cases) {
        if ($B.is_none(_case.guard)) {
            if (irrefutable) {
                irrefutable_error(irrefutable)
            }
            irrefutable = is_irrefutable(_case.pattern)
        }

        if (first) {
            js += prefix + 'if'
            first = false
        } else {
            js += 'else if'
        }
        js += $B.js_from_ast(_case, scopes)
    }
    return prefix + `$B.set_lineno(frame, ${this.lineno})\n`+ js
}

$B.ast.MatchAs.prototype.to_js = function(scopes) {
    // if the pattern is None, the node represents a capture pattern
    // (i.e a bare name) and will always succeed.
    var scope = $B.last(scopes)
    var name = $B.is_none(this.name) ? '_' : this.name,
        params
    if ($B.is_none(this.pattern)) {
        params = `capture: '${name}'`
    } else {
        var pattern = $B.js_from_ast(this.pattern, scopes)
        if (this.pattern instanceof $B.ast.MatchAs && ! $B.is_none(this.pattern.name)) {
            // put inner MatchAs pattern inside a one-element group, otherwise
            // the inner MatchAs name would be overridden by this MatchAs name
            pattern = `group: [{${pattern}}]`
        }
        params = `${pattern}, alias: '${name}'`
    }
    if (scope.bindings) {
        if (scope.bindings.indexOf(name) > -1) {
            compiler_error(this,
                `multiple assignment to name '${name}' in pattern`)
        }
        scope.bindings.push(name)
    }
    return params
}

$B.ast.MatchClass.prototype.to_js = function(scopes) {
    var names = []
    for (let pattern of this.patterns.concat(this.kwd_patterns)) {
        let name = pattern.name
        if (! $B.is_none(name)) {
            if (names.indexOf(name) > -1) {
                compiler_error(pattern,
                     `multiple assignment to name '${name}' in pattern`)
            }
            names.push(name)
        }
    }

    names = []
    for (let i = 0; i < this.kwd_attrs.length; i++) {
        let kwd_attr = this.kwd_attrs[i]
        if (names.indexOf(kwd_attr) > -1) {
            compiler_error(this.kwd_patterns[i],
                `attribute name repeated in class pattern: ${kwd_attr}`)
        }
        names.push(kwd_attr)
    }

    var cls = $B.js_from_ast(this.cls, scopes),
        patterns = this.patterns.map(x => `{${$B.js_from_ast(x, scopes)}}`)
    var kw = []
    for (let i = 0, len = this.kwd_patterns.length; i < len; i++) {
        kw.push(this.kwd_attrs[i] + ': {' +
            $B.js_from_ast(this.kwd_patterns[i], scopes) + '}')
    }
    return `class: ${cls}, args: [${patterns}], keywords: {${kw.join(', ')}}`
}

$B.ast.MatchMapping.prototype.to_js = function(scopes) {
    for (let key of this.keys) {
        if(key instanceof $B.ast.Attribute ||
                key instanceof $B.ast.Constant ||
                key instanceof $B.ast.UnaryOp ||
                key instanceof $B.ast.BinOp){
            continue
        } else {
            compiler_error(key,
                'mapping pattern keys may only match literals and attribute lookups')
        }
    }
    var names = []
    for (let pattern of this.patterns) {
        if (pattern instanceof $B.ast.MatchAs && ! $B.is_none(pattern.name)) {
            if (names.indexOf(pattern.name) > -1) {
                compiler_error(pattern,
                    `multiple assignments to name '${pattern.name}' in pattern`)
            }
            names.push(pattern.name)
        }
    }
    var items = []
    for (let i = 0, len = this.keys.length; i < len; i++) {
        let key_prefix = this.keys[i] instanceof $B.ast.Constant ?
                            'literal: ' : 'value: ',
            key = $B.js_from_ast(this.keys[i], scopes),
            value = $B.js_from_ast(this.patterns[i], scopes)
        items.push(`[{${key_prefix}${key}}, {${value}}]`)
    }
    var js = 'mapping: [' + items.join(', ') + ']'
    if (! $B.is_none(this.rest)) {
        js += `, rest: '${this.rest}'`
    }
    return js
}

$B.ast.MatchOr.prototype.to_js = function(scopes) {
    is_irrefutable(this)
    pattern_bindings(this)
    var items = []
    for (var alt of this.patterns) {
        items.push(`{${$B.js_from_ast(alt, scopes)}}`)
    }
    var js = items.join(', ')
    return `or: [${js}]`
}

$B.ast.MatchSequence.prototype.to_js = function(scopes) {
    var items = [],
        names = []
    for (var pattern of this.patterns) {
        if (pattern instanceof $B.ast.MatchAs && ! $B.is_none(pattern.name)) {
            if (names.indexOf(pattern.name) > -1) {
                compiler_error(pattern,
                    `multiple assignments to name '${pattern.name}' in pattern`)
            }
            names.push(pattern.name)
        }
        items.push('{' + $B.js_from_ast(pattern, scopes) + '}')
    }
    return `sequence: [${items.join(', ')}]`
}

$B.ast.MatchSingleton.prototype.to_js = function() {
    var value = this.value === true ? '_b_.True' :
                this.value === false ? '_b_.False' :
                '_b_.None'

    return `literal: ${value}`
}

$B.ast.MatchStar.prototype.to_js = function() {
    var name = $B.is_none(this.name) ? '_' : this.name
    return `capture_starred: '${name}'`
}

$B.ast.MatchValue.prototype.to_js = function(scopes) {
    if (this.value instanceof $B.ast.Constant) {
        return `literal: ${$B.js_from_ast(this.value, scopes)}`
    }else if(this.value instanceof $B.ast.Constant ||
                this.value instanceof $B.ast.UnaryOp ||
                this.value instanceof $B.ast.BinOp ||
                this.value instanceof $B.ast.Attribute){
        return `value: ${$B.js_from_ast(this.value, scopes)}`
    } else {
        compiler_error(this,
            'patterns may only match literals and attribute lookups')
    }
}

$B.ast.Module.prototype.to_js = function(scopes) {
    if (prefix.length != 0) {
        console.log('prefix length at start', prefix.length)
    }
    mark_parents(this)
    // create top scope; namespaces can be passed by exec()
    var name = init_scopes.bind(this)('module', scopes),
        namespaces = scopes.namespaces

    var module_id = name,
        global_name = make_scope_name(scopes),
        mod_name = module_name(scopes)

    var js = `var $B = __BRYTHON__,\n    _b_ = $B.builtins,\n`
    if (! namespaces) {
        js += `    ${global_name} = $B.namespace(${JSON.stringify(module_id)}),\n` +
              `    locals = ${global_name},\n` +
              `    frame = [${JSON.stringify(module_id)}, locals, ` +
              `${JSON.stringify(module_id)}, locals]\n` +
              `    ${make_frame_name(scopes)} = frame,\n` +
              `    frame.enclosing = _b_\n`
    } else {
        // If module is run in an exec(), name "frame" is defined
        js += `    locals = ${namespaces.local_name},\n` +
              `    globals = ${namespaces.global_name}, \n` +
              `    frame = ${namespaces.frame_name}`
        if (name) {
            let local_name = 'locals_' + $B.scope_name(name)
            if (local_name !== namespaces.local_name){
                js += `,\n    ${local_name} = locals`
            }
        }
    }

    // exec() adds no __name__ to the globals it is given
    js += `\nvar __file__ = locals.__file__ = ` +
          `${JSON.stringify(scopes.filename ?? "<string>")}\n` +
          (namespaces ? '' : `locals.__name__ = ${JSON.stringify(name)}\n`) +
          `locals.__doc__ = ${extract_docstring(this, scopes)}\n`

    var insert_positions = js.length

    // for exec(), frame is put on top of the stack inside
    // py_builtin_functions.js / $eval()
    if (! namespaces) {
          js += `$B.enter_frame(frame, __file__, 1)\n`
          js += '\nvar _frame_obj = $B.frame_obj\n'
    }
    if (scopes.postpone_annotations) {
        js += `locals.__annotations__ = $B.empty_dict()\n`
    } else {
        // not enumerable: $annotations is internal, it must not show up in
        // the module __dict__
        js += `Object.defineProperty(locals, '$annotations', ` +
              `{value: {}, writable: true, configurable: true})\n`
        bind('__annotate__', scopes)
    }
    js += 'var stack_length = $B.count_frames()\n'

    js += `try {\n`
    indent()
    js += add_body(this.body, scopes) + '\n' +
          prefix + `$B.leave_frame({locals, value: _b_.None})\n`
    dedent()
    js += prefix + `} catch (err) {\n`
    indent()
    js += prefix + `$B.set_exc_and_trace(frame, err)\n` +
              prefix + `$B.leave_frame({locals, value: _b_.None})\n` +
              prefix + 'throw err\n'
    dedent()
    js += prefix + `}\n`
    var positions = scopes[scopes.length - 1].positions
    if (positions && positions.length > 0) {
        var rest = js.substr(insert_positions)
        js = js.substr(0, insert_positions) +
             `frame.positions = [${positions}]\n`
        js += rest
    }

    scopes.pop()
    if (prefix.length != 0) {
        console.warn('wrong indent !', prefix.length)
        prefix = ''
    }
    return js
}

$B.ast.Name.prototype.to_js = function(scopes) {
    if (this.ctx instanceof $B.ast.Store) {
        // In which namespace should it be stored ?
        var scope = bind(this.id, scopes)
        if (scope === $B.last(scopes) && scope.freevars.has(this.id)) {
            // name was referenced but is declared local afterwards
            scope.freevars.delete(this.id)
        }
        var scope_name = make_scope_name(scopes, scope)
        return scope_name + '.' + mangle(scopes, scope, this.id)
    } else if (this.ctx instanceof $B.ast.Load) {
        // special case for name '__debug__' (cf. issue #2541)
        if (this.id == '__debug__') {
            return '_b_.__debug__'
        }
        var scope = name_scope(this.id, scopes)
        if (scope.found === $B.last(scopes) && scope.found.type != 'module') {
            let ref = mangle(scopes, scope.found, this.id)
            return `locals.${ref} ?? $B.RSL('${ref}')`
        }
        var res = name_reference(this.id, scopes, this)
        if (this.id == '__debugger__' && res.startsWith('$B.resolve_in_scopes')) {
            // Special case : name __debugger__ is translated to Javascript
            // "debugger" if not bound in Brython code
            return 'debugger'
        }
        if (scope.found && scope.found.type == 'module') {
            // A module global may have been deleted at run time, from globals()
            // It can also be Javascript null or undefined, in this case name
            // resolution will use Object.hasOwn(namespace, name)
            res = `(${res} ?? $B.RS('${this.id}', ${res.split('.')[0]}))`
        }
        return res
    }
}

$B.ast.NamedExpr.prototype.to_js = function(scopes) {
    // Named expressions in a comprehension are bound in the enclosing scope
    var i = scopes.length - 1
    while (scopes[i].type == 'comprehension') {
        i--
    }
    var enclosing_scopes = scopes.slice(0, i + 1)
    enclosing_scopes.symtable = scopes.symtable
    bind(this.target.id, enclosing_scopes)
    return '(' + $B.js_from_ast(this.target, enclosing_scopes) + ' = ' +
        $B.js_from_ast(this.value, scopes) + ')'
}

$B.ast.NamedExpr.prototype._check = function() {
    check_assign_or_delete(this, this.target)
}

$B.ast.Nonlocal.prototype.to_js = function(scopes) {
    var scope = $B.last(scopes)
    for (var name of this.names) {
        scope.nonlocals.add(name)
    }
    return ''
}

$B.ast.Pass.prototype.to_js = function() {
    return prefix + `$B.set_lineno(frame, ${this.lineno})\n` +
           prefix + 'void(0)'
}

$B.ast.Raise.prototype.to_js = function(scopes) {
    var js = prefix + `$B.set_lineno(frame, ${this.lineno})\n` +
             prefix + '$B.$raise('
    if (! $B.is_none(this.exc)) {
        js += $B.js_from_ast(this.exc, scopes)
    }
    if (! $B.is_none(this.cause)) {
        js += ', ' + $B.js_from_ast(this.cause, scopes)
    }
    return js + ')'
}

$B.ast.Return.prototype.to_js = function(scopes) {
    // check that return is inside a function
    if (last_scope(scopes).type != 'def') {
        compiler_error(this, "'return' outside function")
    }

    compiler_check(this)
    var js = prefix + `$B.set_lineno(frame, ${this.lineno})\n` +
             prefix + `return $B.trace_return_and_leave(frame, ` +
             (! $B.is_none(this.value) ? $B.js_from_ast(this.value, scopes) : ' _b_.None') +
             ')\n'
    return js
}

function remove_escapes(value) {
    for (var key in $B.escape2cp) { // in py_string.js
        value = value.replace(new RegExp('\\\\' + key, 'g'), $B.escape2cp[key])
    }
    return value
}

$B.ast.Set.prototype.to_js = function(scopes) {
    var elts = []
    for (var elt of this.elts) {
        var js
        if (elt instanceof $B.ast.Constant && typeof elt.value != 'string') {
            // a string constant would be stored under a compile-time hash of
            // remove_escapes(value), which diverges from the value actually
            // stored (js_from_ast) and from its runtime hash; route it through
            // the item path so set_add hashes the stored value
            let _hash = $B.$hash(elt.value)
            if (typeof _hash === 'bigint') {
                _hash = _hash + 'n'
            }
            js = `{constant: [${$B.js_from_ast(elt, scopes)}, ` +
                 `${_hash}]}`
        } else if (elt instanceof $B.ast.Starred) {
            js = `{starred: ${$B.js_from_ast(elt.value, scopes)}}`
        } else {
            js = `{item: ${$B.js_from_ast(elt, scopes)}}`
        }
        elts.push(js)
    }

    return `_b_.set.$literal([${elts.join(', ')}])`
}

$B.ast.SetComp.prototype.to_js = function(scopes) {
    return make_comp.bind(this)(scopes)
}

$B.ast.Slice.prototype.to_js = function(scopes) {
    var lower = $B.is_none(this.lower) ? '_b_.None' : $B.js_from_ast(this.lower, scopes),
        upper = $B.is_none(this.upper) ? '_b_.None' : $B.js_from_ast(this.upper, scopes),
        step = $B.is_none(this.step) ? '_b_.None' : $B.js_from_ast(this.step, scopes)
    return `_b_.slice.$fast_slice(${lower}, ${upper}, ${step})`
}

$B.ast.Starred.prototype.to_js = function(scopes) {
    if (this.$handled) {
        return `_b_.list.$unpack(${$B.js_from_ast(this.value, scopes)})`
    }
    if (this.ctx instanceof $B.ast.Store) {
        compiler_error(this,
            "starred assignment target must be in a list or tuple")
    } else {
        compiler_error(this, "can't use starred expression here")
    }
}

$B.ast.Subscript.prototype.to_js = function(scopes) {
    var value = $B.js_from_ast(this.value, scopes),
        slice = $B.js_from_ast(this.slice, scopes)
    var inum = add_to_positions(scopes, this)
    if (this.slice instanceof $B.ast.Slice) {
        return `$B.getitem_slice(${value}, ${slice}, ${inum})`
    } else {
        return `$B.$getitem(${value}, ${slice}, ${inum})`
    }
}

$B.ast.TemplateStr.prototype.to_js = function(scopes) {
    var js = prefix + '$B.$call($B.Template, '
    var items = []
    var expect_str = true
    // a template must start and end with a string (possibly empty)
    // 2 consecutive interpolations are separated by an empty string
    for (var value of this.values) {
        if (value instanceof $B.ast.Constant) {
            items.push(value.to_js(scopes))
        } else if (value instanceof $B.ast.Interpolation) {
            items.push(value.to_js(scopes))
        } else {
            throw Error('unexpected type inf temmplate')
        }
    }
    return js + `${items.join(', ')})\n`
}

function handler_to_js(handler, scopes, try_scope, err) {
    if ($B.is_none(handler.name)) {
        return add_body(handler.body, scopes) + '\n'
    }
    var scope = bind(handler.name, scopes)
    var mangled = mangle(scopes, try_scope, handler.name)
    var js = prefix + `locals.${mangled} = ${err}\n` + prefix + 'try {\n'
    indent()
    js += add_body(handler.body, scopes) + '\n'
    dedent()
    // unbound after the handler, where a read must check it, even of a name
    // bound before the try statement, in the scopes it is a subscope of
    for (var s = scope; s; s = s.parent) {
        s.locals.delete(mangled)
    }
    return js + prefix + '} finally {\n' +
        prefix + tab + `delete locals.${mangled}\n` + prefix + '}\n'
}

$B.ast.Try.prototype.to_js = function(scopes) {
    compiler_check(this)
    var id = make_id(),
        has_except_handlers = this.handlers.length > 0,
        has_else = this.orelse.length > 0,
        has_finally = this.finalbody.length > 0

    var js = prefix + `$B.set_lineno(frame, ${this.lineno})\n` +
             prefix + `try {\n`
    indent()

    // Save stack length. Used if there is an 'else' clause and no 'finally':
    // if the 'try' body ran without an exception and ended with a 'return',
    // don't execute the 'else' clause
    js += prefix + `var stack_length_${id} = $B.count_frames()\n`

    // Save execution stack in case there are return statements and a finally
    // block
    js += prefix + `var save_frame_obj_${id} = $B.frame_obj\n`
    if (has_else) {
        js += prefix + `var failed${id} = false\n`
    }

    var try_scope = copy_scope($B.last(scopes))
    try_scope.type = 'try'
    scopes.push(try_scope)
    js += add_body(this.body, scopes) + '\n'
    dedent()
    if (has_except_handlers) {
        var err = 'err' + id
        js += prefix + '}' // close try
        js += `catch(${err}){\n`
        indent()
        js += prefix + `$B.set_exc_and_trace(frame, ${err})\n`
        if (has_else) {
            js += prefix + `failed${id} = true\n`
        }
        var first = true,
            has_untyped_except = false
        for (var handler of this.handlers) {
            if (first) {
                js += prefix + 'if'
                first = false
            } else {
                js += prefix + '}else if'
            }
            js += `($B.set_lineno(frame, ${handler.lineno})`
            if (! $B.is_none(handler.type)) {
                js += ` && $B.is_exc(${err}, `
                if (handler.type instanceof $B.ast.Tuple) {
                    js += `${$B.js_from_ast(handler.type, scopes)}`
                } else {
                    js += `[${$B.js_from_ast(handler.type, scopes)}]`
                }
                js += `)){\n`
            } else {
                has_untyped_except = true
                js += '){\n'
            }
            indent()
            js += handler_to_js(handler, scopes, try_scope, err)
            if (! ($B.last(handler.body) instanceof $B.ast.Return)) {
                // delete current exception
                js += prefix + '$B.del_exc(frame)\n'
                js += prefix + `$B.frame_obj = save_frame_obj_${id}\n`
            }
            dedent()
        }
        if (! has_untyped_except) {
            // handle other exceptions
            js += prefix + `} else {\n` +
                  prefix + tab + `throw ${err}\n`
        }
        // close last if
        js += prefix + '}\n'
        dedent()
    }
    if (has_else || has_finally) {
        js += prefix + '}' // close try
        js += 'finally{\n'
        indent()
        if (has_else && has_finally) {
            // "else" will be wrapped in a 'try' and
            // "finally" in a 'finally'
            indent()
        }
        var finalbody = prefix + `var exit = false\n` +
                        prefix + `if ($B.count_frames() < stack_length_${id}) {\n` +
                        prefix + tab + `exit = true\n` +
                        prefix + tab +`$B.frame_obj = $B.push_frame(frame)\n` +
                        prefix + `}\n` +
                        add_body(this.finalbody, scopes)
        if(this.finalbody.length > 0 &&
                ! ($B.last(this.finalbody) instanceof $B.ast.Return)){
            finalbody += '\n' + prefix + `if (exit) {\n` +
                         prefix + tab + `$B.leave_frame()\n` +
                         prefix + `}`
        }
        // The 'else' clause is executed if no exception was raised, and if
        // there was no 'return' in the 'try' block (in which case the stack
        // was popped from)
        var elsebody = prefix + `if($B.count_frames() == stack_length_${id} ` +
                       `&& ! failed${id}){\n`
        indent()
        elsebody += add_body(this.orelse, scopes)
        dedent()
        elsebody += '\n' + prefix + '}' // close "if"

        if (has_else && has_finally) {
            dedent()
            js += prefix + `try {\n` +
                  elsebody +
                  '\n' + prefix + '}' + // close "try"
                  `finally{\n` + finalbody + '\n' +
                  prefix + '}\n'
        } else if (has_else && ! has_finally) {
            js += elsebody + '\n'
        } else {
            js += finalbody + '\n'
        }
        dedent()
        js += prefix + '}\n' // close "finally"
    } else {
        js += prefix + '}\n' // close catch
    }
    scopes.pop()
    return js
}

$B.ast.TryStar.prototype.to_js = function(scopes) {
    // PEP 654 try...except*...
    var id = make_id(),
        has_except_handlers = this.handlers.length > 0,
        has_else = this.orelse.length > 0,
        has_finally = this.finalbody.length > 0

    var js = prefix + `$B.set_lineno(frame, ${this.lineno})\n` +
             prefix + `try {\n`
    indent()
    // Save stack length. Used if there is an 'else' clause and no 'finally':
    // if the 'try' body ran without an exception and ended with a 'return',
    // don't execute the 'else' clause
    js += prefix + `var stack_length_${id} = $B.count_frames()\n`

    // Save execution stack in case there are return statements and a finally
    // block
    if (has_finally) {
        js += prefix + `var save_frame_obj_${id} = $B.frame_obj\n`
    }
    if (has_else) {
        js += prefix + `var failed${id} = false\n`
    }

    var try_scope = copy_scope($B.last(scopes))
    scopes.push(try_scope)
    js += add_body(this.body, scopes) + '\n'
    if (has_except_handlers) {
        var err = 'err' + id
        dedent()
        js += prefix + '}' // close try
        js += `catch(${err}){\n`
        indent()
        js += prefix + `$B.set_exc_and_trace(frame, ${err})\n` +
              prefix + `if (! $B.$isinstance(${err}, _b_.BaseExceptionGroup)) {\n` +
              prefix + tab + `${err} = _b_.BaseExceptionGroup.$factory(_b_.None, [${err}])\n` +
              prefix + '}\n' +
              prefix + `function fake_split(exc, condition) {\n` +
              prefix + tab + `return condition(exc) ? ` +
                  `$B.fast_tuple([exc, _b_.None]) : $B.fast_tuple([_b_.None, exc])\n` +
              prefix + '}\n'
        if (has_else) {
            js += prefix + `failed${id} = true\n`
        }
        for (var handler of this.handlers) {
            js += prefix + `$B.set_lineno(frame, ${handler.lineno})\n`
            if (! $B.is_none(handler.type)) {
                js += prefix + "var condition = function(exc) {\n" +
                      prefix + tab + "return $B.$isinstance(exc, " +
                      `${$B.js_from_ast(handler.type, scopes)})\n` +
                      prefix + "}\n" +
                      prefix + `var klass = $B.get_class(${err}),\n`
                indent()
                js += prefix + `split_method = $B.$getattr(klass, 'split'),\n` +
                      prefix + `split = $B.$call(split_method, ${err}, condition),\n` +
                      prefix + 'matching = split[0],\n' +
                      prefix + 'rest = split[1]\n'
                dedent()
                js += prefix + 'if (matching !== _b_.None) {\n'
                indent()
                js += prefix + 'for (var err of matching.excs) {\n'
                indent()
                js += handler_to_js(handler, scopes, try_scope, err)
                if (! ($B.last(handler.body) instanceof $B.ast.Return)) {
                    // delete current exception
                    js += prefix + '$B.del_exc(frame)\n'
                }
                dedent()
                js += prefix + '}\n'
                dedent()
                js += prefix + '}\n'
                js += prefix + `${err} = rest\n`
            }
        }
        js += prefix + `if (${err} !== _b_.None) {\n` +
              prefix + tab + `throw ${err}\n` +
              prefix + '}\n'
        dedent()
    }
    if (has_else || has_finally) {
        js += prefix + '}' // close try
        js += 'finally{\n'
        indent()
        if (has_else && has_finally) {
            indent()
        }
        var finalbody = prefix + `var exit = false\n` +
                        prefix + `if ($B.count_frames() < stack_length_${id}) {\n` +
                        prefix + tab + `exit = true\n` +
                        prefix + tab + `$B.frame_obj = $B.push_frame(frame)\n` +
                        prefix + `}\n` +
                        add_body(this.finalbody, scopes)
        if(this.finalbody.length > 0 &&
                ! ($B.last(this.finalbody) instanceof $B.ast.Return)){
            finalbody += '\n' + prefix + `if (exit) {\n` +
                         prefix + tab + `$B.leave_frame(locals)\n` +
                         prefix + `}`
        }
        // The 'else' clause is executed if no exception was raised, and if
        // there was no 'return' in the 'try' block (in which case the stack
        // was popped from)
        var elsebody = prefix + `if($B.count_frames() == stack_length_${id} ` +
                       `&& ! failed${id}){\n`
        indent()
        elsebody += add_body(this.orelse, scopes)
        dedent()
        elsebody += '\n' + prefix + '}' // close "if"
        if (has_else && has_finally) {
            dedent()
            js += prefix + `try {\n` +
                  elsebody + '\n' +
                  prefix + '}' + // close "try"
                  `finally{\n` + finalbody + '\n' +
                  prefix + '}'
        } else if (has_else && ! has_finally) {
            js += elsebody
        } else {
            js += finalbody
        }
        dedent()
        js += '\n' + prefix + '}\n' // close "finally"
    } else {
        js += prefix + '}\n' // close catch
    }
    scopes.pop()
    return js
}

$B.ast.Tuple.prototype.to_js = function(scopes) {
    return list_or_tuple_to_js.bind(this)('$B.fast_tuple', scopes)
}

$B.ast.TypeAlias.prototype.to_js = function(scopes) {
    // For type aliases, symtable creates 2 blocks, one for the type params
    // and another one for the type alias. We create the 2 matching scopes
    var type_param_scope = new Scope('type_params', 'type_params', this.type_params)
    scopes.push(type_param_scope)
    var type_alias_scope = new Scope('type_alias', 'type_alias', this)
    scopes.push(type_alias_scope)

    var type_params_names = []

    check_type_params(this)

    for (var type_param of this.type_params) {
        if (type_param instanceof $B.ast.TypeVar) {
            type_params_names.push(type_param.name)
        }else if(type_param instanceof $B.ast.TypeVarTuple ||
                type_param instanceof $B.ast.ParamSpec){
            type_params_names.push(type_param.name.id)
        }
    }

    for (var name of type_params_names) {
        bind(name, scopes)
    }

    var qualified_name = qualified_scope_name(scopes, type_alias_scope)
    var value = this.value.to_js(scopes)
    scopes.pop()
    scopes.pop()
    var js = prefix + `$B.import('_typing')\n`
    // create locals for the type param scope
    js += prefix + `var locals_${qualified_scope_name(scopes, type_param_scope)} = {}\n`
    // emulate the function that creates the instance of TypeAliasType
    // as explained in Python Reference
    // https://docs.python.org/3/reference/compound_stmts.html#generic-type-aliases
    let tp_func = `TYPE_PARAMS_OF_${this.name.id}`
    let globals_name = qualified_scope_name(scopes, scopes[0])
    js += prefix + `$B.set_lineno(frame, ${this.lineno})\n`
    js += prefix + `function ${tp_func}() {\n`
    indent()
    js += prefix + `var locals_${qualified_name} = {},\n` +
          prefix + tab + tab + `locals = locals_${qualified_name}, \n` +
          prefix + tab + tab + `type_params = $B.fast_tuple([])\n`
    for (var i = 0, len = this.type_params.length; i < len; i++) {
        js += prefix + `type_params.push(locals.${type_params_names[i]} = ` +
                  `${this.type_params[i].to_js()})\n`
    }
    // create the function called when the attribute __value__ of the
    // TypeAliasType instance is resolved ("lazy evaluation")
    let get_value = prefix + `function get_value() {\n`
    indent()
    get_value += prefix + `let frame_${qualified_name} = ['${tp_func}', locals, '${globals_name}', locals]\n` +
          prefix + `let frame = frame_${qualified_name}\n` +
          prefix + `$B.enter_frame(frame, __file__, ${this.lineno})\n` +
          prefix + `let res = ${value}\n` +
          prefix + `$B.leave_frame()\n` +
          prefix + `return res\n`
    dedent()
    get_value += prefix + `}\n` +
          prefix + `$B.set_type(get_value, $B.function)\n`
    js += get_value

    // The function returns an instance of _typing.TypeAliasType
    js += prefix + `var TA = $B.module_getattr($B.imported._typing, 'TypeAliasType')\n` +
          prefix + `var res = $B.$call(TA, '${this.name.id}', get_value)\n` +
          prefix + `$B.$setattr(res, '__module__', $B.frame_obj.frame[2])\n` +
          prefix + `$B.$setattr(res, '__type_params__', type_params)\n` +
          prefix + `return res\n`
    dedent()
    js += prefix + `}\n` +
          prefix + `locals.${this.name.id} = TYPE_PARAMS_OF_${this.name.id}()`
    return js
}

$B.ast.TypeVar.prototype.to_js = function() {
    check_type_params(this)
    return `$B.$call($B.module_getattr($B.imported._typing, 'TypeVar'), '${this.name}', ` +
        `{[$B.KW]: [{infer_variance: true}]})`
}

$B.ast.TypeVarTuple.prototype.to_js = function() {
    return `$B.$call($B.module_getattr($B.imported._typing, 'TypeVarTuple'), '${this.name.id}')`
}

$B.ast.ParamSpec.prototype.to_js = function() {
    return `$B.$call($B.module_getattr($B.imported._typing, 'ParamSpec'), '${this.name.id}')`
}

$B.ast.UnaryOp.prototype.to_js = function(scopes) {
    var operand = $B.js_from_ast(this.operand, scopes)
    if (this.op instanceof $B.ast.Not) {
        return `! $B.$bool(${operand})`
    }
    if (typeof operand == "number" || operand instanceof Number) {
        if (this.op instanceof $B.ast.UAdd) {
            return operand + ''
        } else if (this.op instanceof $B.ast.USub) {
            return -operand + ''
        }
    }
    var method = opclass2dunder[this.op.constructor.$name],
        op_repr = {UAdd: '+', USub: '-', Invert: '~'}[this.op.constructor.$name]
    // Use CPython-like slot dispatch: resolve the method on the type with
    // the descriptor protocol, so that dunders defined as zero-argument
    // staticmethods (as in sympy.core.numbers) are called without arguments.
    return `$B.call_special_unary(${operand}, '${method}', 'unary ${op_repr}')`
}

$B.ast.While.prototype.to_js = function(scopes) {
    var id = make_id()

    // Create a new scope with the same name to avoid binding in the enclosing
    // scope.
    var scope = $B.last(scopes),
        new_scope = copy_scope(scope, this, id)

    incr_loop(scopes)
    scopes.push(new_scope)

    // Set a variable to detect a "break"
    var js = prefix + `var no_break_${id} = true\n` + loop_turns(id)

    js += prefix + `while($B.set_lineno(frame, ${this.lineno}) && `
    if (this.test instanceof $B.ast.BoolOp) {
        this.test.$dont_evaluate = true
        js += `${$B.js_from_ast(this.test, scopes)}){\n`
    } else {
        js += `$B.$bool(${$B.js_from_ast(this.test, scopes)})){\n`
    }
    indent()
    js += loop_check(id) + add_body(this.body, scopes)
    dedent()
    js += '\n' + prefix + '}\n'

    scopes.pop()
    decr_loop(scopes)

    if (this.orelse.length > 0) {
        js += prefix + `if (no_break_${id}) {\n`
        indent()
        js += add_body(this.orelse, scopes)
        dedent()
        js += '\n' + prefix + '}\n'
    }

    return js
}

$B.ast.With.prototype.to_js = function(scopes) {
    /* PEP 343 says that

    with EXPR as VAR:
        BLOCK

    is transformed into

    mgr = (EXPR)
    exit = type(mgr).__exit__  # Not calling it yet
    value = type(mgr).__enter__(mgr)
    exc = True
    try:
        try:
            VAR = value  # Only if "as VAR" is present
            BLOCK
        except:
            # The exceptional case is handled here
            exc = False
            if not exit(mgr, *sys.exc_info()):
                raise
            # The exception is swallowed if exit() returns true
    finally:
        # The normal and non-local-goto cases are handled here
        if exc:
            exit(mgr, None, None, None)

    */

    function add_item(item, js) {
        var id = make_id()
        var s = prefix + `var mgr_${id} = ` +
              $B.js_from_ast(item.context_expr, scopes) + ',\n' +
              prefix + `klass = $B.get_class(mgr_${id})\n` +
              prefix + `try {\n`
        indent()
        s += prefix + `var exit_${id} = $B.$getattr(mgr_${id}, '__exit__'),\n` +
             prefix + tab + `enter_${id} = $B.$getattr(klass, '__enter__')\n`
        dedent()
        s += prefix + `} catch (err) {\n`
        indent()
        let msg = `' object does not support the context manager protocol` +
                  ' (missed __exit__ method)'
        s += prefix + `var klass_name = $B.class_name(mgr_${id})\n` +
             prefix + `frame.inum = ${inum}\n` +
             prefix + `$B.RAISE(_b_.TypeError, "'" + klass_name + "${msg}")\n`
        dedent()
        s += prefix + `}\n` +
             prefix + `var value_${id} = $B.$call(enter_${id}, mgr_${id}),\n` +
             prefix + tab +  `exc_${id} = true\n`
        if (in_generator) {
            // add/update attribute used to close context managers in
            // leave_frame()
            s += prefix + `locals.$context_managers = locals.$context_managers || []\n` +
                 prefix + `locals.$context_managers.push(mgr_${id})\n`
        }
        s += prefix + 'try {\n'
        indent()
        s += prefix + 'try {\n'
        indent()
        if (! $B.is_none(item.optional_vars)) {
            var value = {to_js: function() {return `value_${id}`}}
            copy_position(value, _with)
            var assign = new $B.ast.Assign([item.optional_vars], value)
            copy_position(assign, _with)
            s += assign.to_js(scopes) + '\n'
        }
        s += js
        dedent()
        s += prefix + `} catch (err_${id}) {\n`
        indent()
        s += prefix + `exc_${id} = false\n` +
             prefix + `err_${id} = $B.exception(err_${id}, frame)\n` +
             prefix + `var lineno_${id} = frame.$lineno\n` +
             prefix + `frame.$lineno = ${lineno}\n` +
             prefix + `var $b = $B.$call(exit_${id}, $B.get_class(err_${id}), ` +
                  `err_${id}, \n` +
             prefix + tab.repeat(4) + `$B.$getattr(err_${id}, '__traceback__'))\n` +
             prefix + `if (! $B.$bool($b)) {\n` +
             prefix + tab + `frame.$lineno = lineno_${id}\n` +
             prefix + tab + `throw err_${id}\n` +
             prefix + `}\n`
        dedent()
        s += prefix + `}\n`
        dedent()
        s += prefix + `}finally{\n`
        indent()
        s += (in_generator ? prefix + `locals.$context_managers.pop()\n` : '') +
             prefix + `if (exc_${id}) {\n` +
             prefix + tab + `frame.$lineno = ${lineno}\n`
        indent()
        s += prefix + `try {\n` +
             prefix + tab + `$B.$call(exit_${id}, _b_.None, _b_.None, _b_.None)\n` +
             prefix + `} catch (err) {\n`
             // If an error occurs in __exit__, make sure the
             // stack frame is preserved (it may have been
             // modified by a "return" in the "with" block)
        indent()
        s += prefix + `if ($B.count_frames() < stack_length) {\n` +
             prefix + tab + `$B.frame_obj = $B.push_frame(frame)\n` +
             prefix + `}\n` +
             prefix + `throw err\n`
        dedent()
        s += prefix + `}\n`
        dedent()
        s += prefix + `}\n`
        dedent()
        s += prefix + `}\n`
        return s
    }

    var _with = this,
        scope = last_scope(scopes),
        lineno = this.lineno

    scope.needs_stack_length = true

    indent(2)
    var inum = add_to_positions(scopes, this)
    var js = add_body(this.body, scopes) + '\n'
    dedent(2)
    var in_generator = scopes.symtable.table.blocks.get(fast_id(scope.ast)).generator
    for (var item of this.items.slice().reverse()) {
        js = add_item(item, js)
    }
    return prefix + `$B.set_lineno(frame, ${this.lineno})\n` + js
}

$B.ast.Yield.prototype.to_js = function(scopes) {
    // Mark current scope as generator
    var scope = last_scope(scopes)
    if (scope.type != 'def') {
        compiler_error(this, "'yield' outside function")
    }
    last_scope(scopes).is_generator = true
    var value = $B.is_none(this.value) ? '_b_.None' : $B.js_from_ast(this.value, scopes)
    return `yield ${value}`
}

$B.ast.YieldFrom.prototype.to_js = function(scopes) {
    /* PEP 380 :

        RESULT = yield from EXPR

    is semantically equivalent to

        _i = iter(EXPR)
        try:
            _y = next(_i)
        except StopIteration as _e:
            _r = _e.value
        else:
            while 1:
                try:
                    _s = yield _y
                except GeneratorExit as _e:
                    try:
                        _m = _i.close
                    except AttributeError:
                        pass
                    else:
                        _m()
                    raise _e
                except BaseException as _e:
                    _x = sys.exc_info()
                    try:
                        _m = _i.throw
                    except AttributeError:
                        raise _e
                    else:
                        try:
                            _y = _m(*_x)
                        except StopIteration as _e:
                            _r = _e.value
                            break
                else:
                    try:
                        if _s is None:
                            _y = next(_i)
                        else:
                            _y = _i.send(_s)
                    except StopIteration as _e:
                        _r = _e.value
                        break
        RESULT = _r
    */
    var scope = last_scope(scopes)
    if (scope.type != 'def') {
        compiler_error(this, "'yield' outside function")
    }
    scope.is_generator = true
    var value = $B.js_from_ast(this.value, scopes)
    var n = make_id()
    var res = `yield* (function* f(){\n`
    indent()
    var js = `
        var _i${n} = _b_.iter(${value.trimRight()}),
            _r${n}
        var failed${n} = false
        try {
            var _y${n} = _b_.next(_i${n})
        } catch (_e) {
            $B.set_exc(_e, frame)
            failed${n} = true
            $B.pmframe = $B.frame_obj.frame
            _e = $B.exception(_e)
            if ($B.is_exc(_e, _b_.StopIteration)) {
                var _r${n} = $B.$getattr(_e, "value")
            } else {
                throw _e
            }
        }
        if (! failed${n}) {
            while (true) {
                var failed1${n} = false
                try {
                    $B.leave_frame()
                    var _s${n} = yield _y${n}
                    $B.frame_obj = $B.push_frame(frame)
                } catch (_e) {
                    $B.set_exc(_e, frame)
                    if ($B.is_exc(_e, _b_.GeneratorExit)) {
                        var failed2${n} = false
                        try {
                            var _m${n} = $B.$getattr(_i${n}, "close")
                        } catch (_e1) {
                            failed2${n} = true
                            if ($B.is_exc(_e1, _b_.AttributeError)) {
                                throw _e1
                            }
                        }
                        if (! failed2${n}) {
                            $B.$call(_m${n})
                        }
                        throw _e
                    } else if ($B.is_exc(_e, _b_.BaseException)) {
                        var sys_module = $B.imported._sys,
                            _x${n} = $B.module_getattr(sys_module, 'exc_info')()
                        var failed3${n} = false
                        try {
                            var _m${n} = $B.$getattr(_i${n}, "throw")
                        } catch (err) {
                            failed3${n} = true
                            if ($B.is_exc(err, [_b_.AttributeError])) {
                                throw err
                            }
                        }
                        if (! failed3${n}) {
                            try {
                                _y${n} = $B.$call(_m${n}, ..._b_.list.$factory(_x${n}))
                            } catch (err) {
                                if ($B.is_exc(err, [_b_.StopIteration])) {
                                    _r${n} = $B.$getattr(err, "value")
                                    break
                                }
                                throw err
                            }
                        }
                    }
                }
                if (! failed1${n}) {
                    try {
                        if (_s${n} === _b_.None) {
                            _y${n} = _b_.next(_i${n})
                        } else {
                            _y${n} = $B.$call($B.$getattr(_i${n}, "send"), _s${n})
                        }
                    } catch (err) {
                        if ($B.is_exc(err, [_b_.StopIteration])) {
                            _r${n} = $B.$getattr(err, "value")
                            break
                        }
                        throw err
                    }
                }
            }
        }
        return _r${n}`
    var lines = js.split('\n').slice(1)
    var head = lines[0].length - lines[0].trimLeft().length
    for (var line of lines) {
        var trimmed = line.trimLeft(),
            tlen = trimmed.length
        if (tlen == 0) {
            res += '\n'
            continue
        }
        var line_head = line.length - tlen
        var line_indent = (line_head - head) / 4
        if (line_indent < 0) {
            console.warn('wrong indentation')
            line_indent = 0
        }
        res += prefix + tab.repeat(line_indent) + trimmed + '\n'
    }
    dedent()
    res += prefix + '})()'

    return res
}

var state = {}

$B.js_from_root = function(arg) {
    var ast_root = arg.ast,
        symtable = arg.symtable,
        filename = arg.filename,
        src = arg.src,
        namespaces = arg.namespaces,
        imported = arg.imported

    if ($B.show_ast_dump) {
        console.log($B.ast_dump(ast_root))
    }
    if ($B.compiler_check) {
        $B.compiler_check(ast_root, symtable)
    }
    var scopes = []
    state.filename = filename
    scopes.symtable = symtable
    scopes.filename = filename
    if ($B.get_class(src) === $B.code) {
        scopes.src = src.source
    } else {
        scopes.src = src
    }
    scopes.namespaces = namespaces
    scopes.imported = imported
    scopes.imports = {}
    scopes.indent = 0
    scopes.postpone_annotations = scopes.symtable.table.future.features &
            $B.CO_FUTURE_ANNOTATIONS
    var js_tab = $B.get_option('js_tab')
    tab = ' '.repeat(js_tab)
    var js = ast_root.to_js(scopes)
    return {js, imports: scopes.imports}
}

$B.js_from_ast = function(ast, scopes) {
    if (! scopes.symtable) {
        throw Error('perdu symtable')
    }
    scopes = scopes || []
    if (ast.to_js !== undefined) {
        if (ast.col_offset === undefined) {
            var klass = ast.constructor.$name
            if (['match_case'].indexOf(klass) == -1) {
                console.log('no col_offset for', klass)
                console.log(ast)
                throw Error('no col offset')
            }
        }
        if (ast._check) {
            ast._check(scopes)
        }
        return ast.to_js(scopes)
    }
    console.log("unhandled", ast.constructor.$name, ast, typeof ast)
    return '// unhandled class ast.' + ast.constructor.$name
}

})(__BRYTHON__);


