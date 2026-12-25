const code = String.raw;
export default [
  {
    id: 'array-string-vector',
    part: '核心语法',
    tag: '数据结构',
    title: '数组、string 与 vector',
    minutes: 17,
    goal: '会用标准容器代替手写数组',
    summary: 'C 数组的坑、std::string 常用操作、vector 的增删与容量、越界访问的代价。',
    blocks: [
      { type: 'p', text: 'C++ 有三种"一串数据"：C 风格数组、`std::string`、`std::vector`。实际项目中，**优先用 string 和 vector**，它们是自动管理内存的，不会因为长度变化而崩溃。' },
      { type: 'h2', text: 'C 风格数组：快，但危险' },
      { type: 'code', lang: 'cpp', name: 'array.cpp', code: code`
#include <iostream>

int main() {
    int a[5] = {1, 2, 3, 4, 5};
    int b[5]{};                  // 全部初始化为 0
    std::cout << a[0] << " " << b[4] << "\n";

    // 长度只能在定义处用 sizeof 算出来
    int len = sizeof(a) / sizeof(a[0]);
    std::cout << "长度 " << len << "\n";

    // 越界不报错！这是 C++ 最危险的特性之一
    // a[99] = 1;   // 未定义行为，可能破坏别的变量或直接崩溃

    for (int i = 0; i < len; ++i) std::cout << a[i] << " ";
    std::cout << "\n";
    return 0;
}
` },
      { type: 'note', kind: 'danger', title: '越界不检查', text: '`a[5]` 不会抛异常，它会读写内存里"隔壁"的数据。想安全就用 `std::vector` 的 `.at(i)`（越界抛 `std::out_of_range`）。' },

      { type: 'h2', text: 'std::string' },
      { type: 'code', lang: 'cpp', name: 'string.cpp', code: code`
#include <iostream>
#include <string>

int main() {
    std::string s = "Hello";
    s += ", C++";                     // 追加
    std::cout << s << " 长度 " << s.size() << "\n";
    std::cout << s.substr(0, 5) << "\n";        // Hello

    std::cout << s.find("C++") << "\n";          // 7，找不到返回 npos
    if (s.find("Java") == std::string::npos) {
        std::cout << "没有 Java\n";
    }

    s.replace(0, 5, "Hi");            // 把前 5 个字符换成 Hi
    std::cout << s << "\n";           // Hi, C++

    // 数字与字符串互转
    std::string num = std::to_string(42);
    int n = std::stoi("123");
    double d = std::stod("3.14");
    std::cout << num << " " << n + 1 << " " << d << "\n";

    // 逐字符遍历 + 引用修改
    for (char& c : s) c = std::toupper(static_cast<unsigned char>(c));
    std::cout << s << "\n";           // HI, C++
    return 0;
}
` },

      { type: 'h2', text: 'std::vector：会自己变长的数组' },
      { type: 'code', lang: 'cpp', name: 'vector.cpp', code: code`
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v;                 // 空
    std::vector<int> a{1, 2, 3};        // 列表初始化
    std::vector<int> b(5, 7);           // 5 个 7
    std::vector<int> c(3);              // 3 个 0

    v.push_back(10);                    // 末尾追加
    v.push_back(20);
    v.emplace_back(30);                 // 原地构造，比 push_back 少一次拷贝

    std::cout << v.size() << " " << v[0] << " " << v.back() << "\n";
    std::cout << v.at(1) << "\n";       // 带越界检查

    v.pop_back();                       // 删除末尾
    v.insert(v.begin(), 5);             // 头部插入（O(n)，慎用）
    v.erase(v.begin());                 // 删除第一个

    std::cout << "容量 " << v.capacity() << " 大小 " << v.size() << "\n";
    v.clear();                          // 清空元素，容量保留
    return 0;
}
` },
      { type: 'note', kind: 'tip', title: 'size 与 capacity', text: '`size()` 是元素个数，`capacity()` 是已分配内存能放多少。`push_back` 超出容量时会成倍扩容，所以**已知规模时先 `reserve(n)`** 能避免反复拷贝。' },
      { type: 'code', lang: 'cpp', name: 'reserve.cpp', code: code`
#include <vector>

std::vector<int> make(int n) {
    std::vector<int> v;
    v.reserve(n);            // 一次分配够，避免多次扩容
    for (int i = 0; i < n; ++i) v.push_back(i);
    return v;
}
` },
      { type: 'table', head: ['操作', '容器', '复杂度'], rows: [
        ['随机访问 `v[i]`', 'vector / 数组', 'O(1)'],
        ['末尾追加', 'vector', '均摊 O(1)'],
        ['中间插入/删除', 'vector', 'O(n)'],
        ['查找值', 'vector', 'O(n)'],
        ['头部插入', 'vector', 'O(n)（用 deque 更好）']
      ] },
      { type: 'h2', text: '二维数据' },
      { type: 'code', lang: 'cpp', name: 'matrix.cpp', code: code`
#include <iostream>
#include <vector>

int main() {
    // 3 行 4 列，全部填 0
    std::vector<std::vector<int>> grid(3, std::vector<int>(4, 0));

    for (int i = 0; i < 3; ++i)
        for (int j = 0; j < 4; ++j)
            grid[i][j] = i * 4 + j;

    for (const auto& row : grid) {
        for (int x : row) std::cout << x << "\t";
        std::cout << "\n";
    }
    return 0;
}
` },

      { type: 'quiz', questions: [
        { q: '访问 `vector` 越界元素时用哪个方法能抛异常？', options: ['v[i]', 'v.at(i)', 'v.front()', 'v.data()'], answer: 1, explain: 'at() 带边界检查，越界抛 std::out_of_range；[] 不检查。' },
        { q: '已知要存 10 万个元素，最该先做什么？', options: ['先 resize', '先 reserve(100000)', '先 clear', '什么都不用'], answer: 1, explain: 'reserve 预分配容量，避免 push_back 过程中反复扩容拷贝。' },
        { q: '`std::string::find` 找不到时返回？', options: ['-1', '0', 'npos', '抛异常'], answer: 2, explain: '返回 std::string::npos（一个很大的无符号值），不要和 -1 比。' }
      ] }
    ]
  },
  {
    id: 'functions',
    part: '核心语法',
    tag: '函数',
    title: '函数、重载与参数传递',
    minutes: 16,
    goal: '理解值传递与引用传递',
    summary: '声明与定义、按值/按引用传参、默认参数、函数重载、inline 与递归。',
    blocks: [
      { type: 'p', text: 'C++ 函数调用默认是**按值传递**：实参被复制一份。想改原变量或者避免大对象拷贝，就要用引用。这一条决定了你 90% 的参数写法。' },
      { type: 'code', lang: 'cpp', name: 'func.cpp', code: code`
#include <iostream>

// 声明（函数原型）：告诉编译器有这么个函数
int add(int a, int b);

// 定义
int add(int a, int b) {
    return a + b;
}

void printHello() {          // 无返回值
    std::cout << "Hello\n";
}

int main() {
    std::cout << add(2, 3) << "\n";
    printHello();
    return 0;
}
` },
      { type: 'h2', text: '三种参数传递方式' },
      { type: 'code', lang: 'cpp', name: 'pass.cpp', code: code`
#include <iostream>
#include <string>
#include <vector>

void byValue(int x) { x = 100; }              // 改副本，外部不变

void byRef(int& x) { x = 100; }               // 改原变量

void byConstRef(const std::string& s) {       // 不拷贝，也保证不改
    std::cout << s.size() << "\n";
}

void fill(std::vector<int>& out) {            // 用引用"返回"多个结果
    out.push_back(1);
    out.push_back(2);
}

int main() {
    int a = 5;
    byValue(a);   std::cout << a << "\n";     // 5
    byRef(a);     std::cout << a << "\n";     // 100

    byConstRef("hello");
    std::vector<int> v;
    fill(v);
    std::cout << v.size() << "\n";            // 2
    return 0;
}
` },
      { type: 'table', head: ['写法', '拷贝', '能否修改实参', '适用'], rows: [
        ['`int x`', '会', '否', '小类型（int/double/指针）'],
        ['`int& x`', '不会', '能', '需要修改调用方变量'],
        ['`const int& x`', '不会', '否', '大对象只读（string/vector）'],
        ['`int&& x`', '不会', '能（移动）', '接收临时对象、实现移动']
      ] },
      { type: 'note', kind: 'tip', title: '经验法则', text: '内置小类型按值传；`std::string`、`std::vector`、自定义类按 `const&` 传；只有确实要修改时才用非 const 引用。' },

      { type: 'h2', text: '默认参数与重载' },
      { type: 'code', lang: 'cpp', name: 'overload.cpp', code: code`
#include <iostream>
#include <string>

void greet(const std::string& name, const std::string& prefix = "你好") {
    std::cout << prefix << "，" << name << "\n";
}

// 重载：同名不同参数列表
int area(int side) { return side * side; }
int area(int w, int h) { return w * h; }
double area(double r) { return 3.14159 * r * r; }

int main() {
    greet("小明");
    greet("小红", "早上好");
    std::cout << area(3) << " " << area(3, 4) << " " << area(2.0) << "\n";
    return 0;
}
` },
      { type: 'note', kind: 'warn', title: '默认参数只能写在声明里', text: '如果函数有声明和定义，默认值写在**声明**处，定义处不要重复写。另外重载时如果参数能隐式互转，容易出现二义性调用错误。' },

      { type: 'h2', text: '递归与内联' },
      { type: 'code', lang: 'cpp', name: 'recursion.cpp', code: code`
#include <iostream>

long long factorial(int n) {
    if (n <= 1) return 1;             // 递归出口必须有
    return n * factorial(n - 1);
}

int fib(int n) {                      // 朴素递归，指数级复杂度，仅作示例
    return n < 2 ? n : fib(n - 1) + fib(n - 2);
}

inline int square(int x) { return x * x; }   // 建议内联，减少调用开销

int main() {
    std::cout << factorial(10) << "\n";   // 3628800
    std::cout << fib(10) << "\n";         // 55
    std::cout << square(7) << "\n";       // 49
    return 0;
}
` },
      { type: 'note', kind: 'danger', title: '递归要有出口', text: '忘记递归终止条件会导致栈溢出（segmentation fault）。递归深度超过几万层时，即使逻辑正确也可能崩，此时应改写成循环。' },

      { type: 'h2', text: '返回多个值与结构化绑定' },
      { type: 'code', lang: 'cpp', name: 'multi_return.cpp', code: code`
#include <iostream>
#include <utility>      // std::pair
#include <tuple>

std::pair<int, int> minmax(int a, int b) {
    return a < b ? std::make_pair(a, b) : std::make_pair(b, a);
}

std::tuple<int, int, double> stats() {
    return {1, 100, 50.5};
}

int main() {
    auto [lo, hi] = minmax(7, 3);            // C++17 结构化绑定
    std::cout << lo << " " << hi << "\n";

    auto [mn, mx, avg] = stats();
    std::cout << mn << " " << mx << " " << avg << "\n";
    return 0;
}
` },

      { type: 'quiz', questions: [
        { q: '想通过函数修改调用方的 `std::vector`，参数应写成？', options: ['std::vector v', 'const std::vector& v', 'std::vector& v', 'std::vector* const v'], answer: 2, explain: '非 const 引用才能修改实参本身且不拷贝。' },
        { q: '默认参数应该写在哪里？', options: ['只能写在定义处', '只能写在声明处', '两处都要写', '写在调用处'], answer: 1, explain: '有声明时默认值写在声明里，定义处不能再写。' },
        { q: '大对象只读传参的最佳选择？', options: ['按值传递', 'const 引用', '指针', '全局变量'], answer: 1, explain: 'const& 避免拷贝，同时向调用方保证不会被修改。' }
      ] }
    ]
  },
  {
    id: 'pointers-memory',
    part: '核心语法',
    tag: '内存',
    title: '指针、引用与内存管理',
    minutes: 20,
    goal: '看懂指针，避免内存泄漏',
    summary: '取地址与解引用、nullptr、栈与堆、new/delete、悬垂指针与智能指针。',
    blocks: [
      { type: 'p', text: '指针存的是**地址**。它是 C++ 强大和危险的同源：能直接操作内存，也就意味着写错一行可能崩掉整个程序。现代 C++ 的宗旨是——**尽量不自己 new/delete**。' },
      { type: 'h2', text: '取地址与解引用' },
      { type: 'code', lang: 'cpp', name: 'ptr.cpp', code: code`
#include <iostream>

int main() {
    int x = 42;
    int* p = &x;              // & 取地址

    std::cout << p << "\n";   // 地址，如 0x7ffd...
    std::cout << *p << "\n";  // 42，* 解引用

    *p = 100;                 // 通过指针改原变量
    std::cout << x << "\n";   // 100

    int* q = nullptr;         // 空指针，优于 NULL 和 0
    if (q == nullptr) std::cout << "q 是空指针\n";

    // *q;   // 解引用空指针 → 段错误
    return 0;
}
` },
      { type: 'note', kind: 'danger', title: '解引用前必须判空', text: '`*nullptr` 会导致未定义行为，运行时通常表现为 "Segmentation fault"。任何来自外部（函数返回值、数组元素）的指针，用前都要判空。' },

      { type: 'h2', text: '指针与引用的区别' },
      { type: 'table', head: ['对比项', '指针', '引用'], rows: [
        ['是否可为空', '可以（nullptr）', '不可以，必须绑定对象'],
        ['能否换绑', '可以重新指向', '绑定后不能改'],
        ['语法', '需要 `*` 解引用', '像普通变量一样用'],
        ['常见用途', '动态内存、可选参数、数据结构', '函数参数、返回值']
      ] },
      { type: 'code', lang: 'cpp', name: 'ref_vs_ptr.cpp', code: code`
int a = 1, b = 2;

int& r = a;      // r 是 a 的别名
r = 10;          // a 变成 10
// int& r2;      // 错误：引用必须初始化

int* p = &a;
p = &b;          // 指针可以改指向
*p = 20;         // b 变成 20
` },

      { type: 'h2', text: '栈与堆' },
      { type: 'code', lang: 'cpp', name: 'heap.cpp', code: code`
#include <iostream>
#include <memory>

void stackDemo() {
    int local = 1;              // 栈：函数返回自动销毁
}

void heapDemoOld() {
    int* p = new int(42);       // 堆：手动申请
    std::cout << *p << "\n";
    delete p;                   // 必须手动释放，否则内存泄漏
    p = nullptr;                // 避免悬垂指针
}

void heapDemoNew() {
    auto p = std::make_unique<int>(42);    // 推荐：自动释放
    std::cout << *p << "\n";
}   // 离开作用域自动 delete

int main() {
    stackDemo();
    heapDemoOld();
    heapDemoNew();
    return 0;
}
` },
      { type: 'note', kind: 'warn', title: 'delete 之后置空', text: '`delete p` 只是归还内存，`p` 仍指向那块已失效的地址。继续使用（或再次 delete）就是未定义行为。养成 `delete p; p = nullptr;` 的习惯。' },

      { type: 'h2', text: '三个经典内存错误' },
      { type: 'list', ordered: true, items: [
        '**内存泄漏**：`new` 之后没有 `delete`，程序越跑越占内存。用 `unique_ptr` 从根上避免。',
        '**悬垂指针**：对象已销毁，指针还在用。常见于返回局部变量的地址。',
        '**重复释放**：两个指针指向同一块内存，各自 delete 一次，程序崩溃。'
      ] },
      { type: 'code', lang: 'cpp', name: 'dangling.cpp', code: code`
#include <iostream>

int* bad() {
    int local = 5;
    return &local;      // 危险：函数返回后局部变量已销毁
}

int main() {
    // int* p = bad();
    // std::cout << *p;   // 未定义行为，可能打印垃圾值

    // 正确做法：返回智能指针，或让调用方提供输出参数
    return 0;
}
` },

      { type: 'h2', text: '三种智能指针' },
      { type: 'table', head: ['类型', '语义', '场景'], rows: [
        ['`std::unique_ptr`', '独占所有权，不可拷贝', '默认选择'],
        ['`std::shared_ptr`', '引用计数，共享所有权', '多方共享同一对象'],
        ['`std::weak_ptr`', '不增加计数，观察者', '打破 shared_ptr 循环引用']
      ] },
      { type: 'code', lang: 'cpp', name: 'smart.cpp', code: code`
#include <iostream>
#include <memory>

struct Node {
    int value;
    explicit Node(int v) : value(v) {}
};

int main() {
    auto n = std::make_unique<Node>(7);
    std::cout << n->value << "\n";

    auto shared = std::make_shared<Node>(9);
    std::cout << shared.use_count() << "\n";     // 1
    {
        auto copy = shared;
        std::cout << copy.use_count() << "\n";   // 2
    }
    std::cout << shared.use_count() << "\n";     // 1

    std::weak_ptr<Node> weak = shared;           // 不增加计数
    if (auto locked = weak.lock()) {
        std::cout << "对象还活着 " << locked->value << "\n";
    }
    return 0;
}
` },
      { type: 'note', kind: 'tip', title: '优先 make_unique / make_shared', text: '它们比裸 `new` 更安全（异常安全），也少写类型。只有需要自定义删除器时才用 `unique_ptr<T, Deleter>` 的构造函数形式。' },

      { type: 'quiz', questions: [
        { q: '`delete p` 之后继续使用 `p` 会发生什么？', options: ['安全，返回 0', '未定义行为，可能崩溃', '自动置为 nullptr', '编译报错'], answer: 1, explain: 'delete 不改变指针值，它变成悬垂指针。' },
        { q: '需要独占所有权、自动释放的对象，应使用？', options: ['int*', 'std::unique_ptr', 'std::shared_ptr', '裸 new'], answer: 1, explain: 'unique_ptr 独占且离开作用域自动释放，是最常用选择。' },
        { q: '`shared_ptr` 之间互相持有会造成？', options: ['编译错误', '引用计数永不归零的内存泄漏', '性能变快', '自动释放'], answer: 1, explain: '循环引用导致计数不为 0，需用 weak_ptr 打破循环。' }
      ] }
    ]
  },
  {
    id: 'struct-class',
    part: '核心语法',
    tag: '面向对象',
    title: '结构体与类',
    minutes: 19,
    goal: '用类封装数据与行为',
    summary: 'struct/class 的差别、构造函数与初始化列表、const 成员函数、封装与 static 成员。',
    blocks: [
      { type: 'p', text: '`struct` 和 `class` 在 C++ 里几乎一样，唯一区别是**默认访问权限**：struct 默认 public，class 默认 private。所以"纯数据聚合"用 struct 更省事。' },
      { type: 'code', lang: 'cpp', name: 'struct.cpp', code: code`
#include <iostream>
#include <string>

struct Point {
    double x{0};
    double y{0};

    double length() const {                 // const：承诺不修改成员
        return x * x + y * y;
    }
};

int main() {
    Point p{3, 4};                          // 聚合初始化
    std::cout << p.x << "," << p.y << " -> " << p.length() << "\n";

    Point origin;                           // 成员有默认值，都是 0
    std::cout << origin.x << "\n";
    return 0;
}
` },
      { type: 'h2', text: '类：构造、析构与封装' },
      { type: 'code', lang: 'cpp', name: 'account.cpp', code: code`
#include <iostream>
#include <string>
#include <stdexcept>

class Account {
public:
    Account(std::string owner, double balance = 0.0)
        : owner_(std::move(owner)), balance_(balance) {     // 初始化列表
        if (balance < 0) throw std::invalid_argument("余额不能为负");
    }

    ~Account() = default;                     // 析构函数，用于释放资源

    void deposit(double amount) {
        if (amount <= 0) throw std::invalid_argument("金额必须为正");
        balance_ += amount;
    }

    void withdraw(double amount) {
        if (amount > balance_) throw std::runtime_error("余额不足");
        balance_ -= amount;
    }

    double balance() const { return balance_; }        // const 成员函数
    const std::string& owner() const { return owner_; }

private:
    std::string owner_;
    double balance_{0.0};
};

int main() {
    Account a("小明", 100);
    a.deposit(50);
    a.withdraw(30);
    std::cout << a.owner() << " 余额 " << a.balance() << "\n";
    try {
        a.withdraw(1000);
    } catch (const std::exception& e) {
        std::cout << "操作失败：" << e.what() << "\n";
    }
    return 0;
}
` },
      { type: 'note', kind: 'tip', title: '为什么用成员初始化列表', text: '`balance_(balance)` 是**初始化**，而函数体内的赋值是"先默认构造再赋值"。对 `const` 成员、引用成员和没有默认构造函数的成员，只能用初始化列表。' },

      { type: 'h2', text: '构造函数家族' },
      { type: 'table', head: ['种类', '写法', '用途'], rows: [
        ['默认构造', '`Account()`', '无参创建对象'],
        ['带参构造', '`Account(std::string, double)`', '创建时初始化'],
        ['拷贝构造', '`Account(const Account&)`', '用同类型对象初始化'],
        ['移动构造', '`Account(Account&&)`', '接管临时对象的资源'],
        ['委托构造', '`Account() : Account("无名") {}`', '复用其它构造函数'],
        ['`explicit`', '`explicit Account(int)`', '禁止隐式单参转换']
      ] },
      { type: 'code', lang: 'cpp', name: 'explicit_rule.cpp', code: code`
class Meters {
public:
    explicit Meters(double v) : value_(v) {}    // 阻止 double 隐式变 Meters
    double value() const { return value_; }
private:
    double value_;
};

void printLength(Meters m) { /* ... */ }

int main() {
    Meters m(3.5);
    // printLength(3.5);      // 编译错误，正因为有 explicit
    printLength(Meters(3.5)); // 必须显式构造
    return 0;
}
` },
      { type: 'note', kind: 'warn', title: '单参数构造函数默认加 explicit', text: '否则 `void f(Account)` 可以被 `f("字符串")` 意外调用，产生难以察觉的隐式转换。这是 Google C++ 风格指南的强制要求。' },

      { type: 'h2', text: 'static 成员与 const 正确性' },
      { type: 'code', lang: 'cpp', name: 'static.cpp', code: code`
#include <iostream>
#include <string>

class User {
public:
    User(std::string name) : name_(std::move(name)) { ++count_; }
    ~User() { --count_; }

    static int count() { return count_; }        // 静态成员函数：不属于某个对象

    const std::string& name() const { return name_; }
    void rename(const std::string& n) { name_ = n; }

private:
    std::string name_;
    static int count_;                            // 声明
};

int User::count_ = 0;                             // 定义（C++17 可用 inline static）

int main() {
    std::cout << User::count() << "\n";           // 0
    User a("小明"), b("小红");
    std::cout << User::count() << "\n";           // 2
    return 0;
}
` },
      { type: 'note', kind: 'tip', title: 'const 成员函数的意义', text: '标记 `const` 后，该函数不能修改成员变量。这既是对调用方的承诺，也让 `const` 对象能调用它——否则你的类一大半方法在 const 引用上都用不了。' },

      { type: 'quiz', questions: [
        { q: 'struct 与 class 的唯一区别是？', options: ['能否有成员函数', '默认访问权限不同', '能否继承', '内存布局不同'], answer: 1, explain: 'struct 默认 public 继承和 public 成员，class 默认 private。' },
        { q: '成员初始化列表相比在构造函数体内赋值，优势是？', options: ['语法更短', '真正的初始化，const 与引用成员必须用它', '自动判空', '线程安全'], answer: 1, explain: 'const、引用、无默认构造的成员只能通过初始化列表初始化。' },
        { q: '`explicit` 修饰单参数构造函数的作用？', options: ['禁止拷贝', '禁止隐式类型转换', '加速构造', '允许继承'], answer: 1, explain: '避免编译器悄悄把别的类型转成这个类。' }
      ] }
    ]
  }
];
