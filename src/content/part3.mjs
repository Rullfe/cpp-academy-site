const code = String.raw;
export default [
  {
    id: 'inheritance',
    part: '面向对象与 STL',
    tag: '面向对象',
    title: '继承、多态与虚函数',
    minutes: 18,
    goal: '用基类指针统一处理不同子类',
    summary: 'public 继承、virtual/override、纯虚函数与抽象类、虚析构、对象切片与 dynamic_cast。',
    blocks: [
      { type: 'p', text: '多态让你写一次代码，处理多种具体类型。关键是**用基类指针或引用调用虚函数**，实际执行哪个版本由对象的真实类型在运行时决定。' },
      { type: 'code', lang: 'cpp', name: 'inherit.cpp', code: code`
#include <iostream>
#include <memory>
#include <vector>
#include <string>

class Shape {
public:
    virtual ~Shape() = default;                    // 多态基类必须有虚析构

    virtual double area() const = 0;               // 纯虚：类变成抽象类
    virtual std::string name() const { return "Shape"; }
};

class Circle : public Shape {
public:
    explicit Circle(double r) : r_(r) {}
    double area() const override { return 3.14159 * r_ * r_; }   // override 让编译器检查
    std::string name() const override { return "圆"; }
private:
    double r_;
};

class Rect : public Shape {
public:
    Rect(double w, double h) : w_(w), h_(h) {}
    double area() const override { return w_ * h_; }
    std::string name() const override { return "矩形"; }
private:
    double w_, h_;
};

int main() {
    std::vector<std::unique_ptr<Shape>> shapes;
    shapes.push_back(std::make_unique<Circle>(2));
    shapes.push_back(std::make_unique<Rect>(3, 4));

    double total = 0;
    for (const auto& s : shapes) {
        std::cout << s->name() << " 面积 " << s->area() << "\n";
        total += s->area();
    }
    std::cout << "总面积 " << total << "\n";
    return 0;
}
` },
      { type: 'note', kind: 'danger', title: '没有 virtual 就没有多态', text: '基类函数不加 `virtual`，`s->area()` 会按**静态类型**（Shape）调用，得到基类版本。这是 C++ 里最隐蔽的 bug 之一，加 `override` 能提前发现写错函数签名。' },

      { type: 'h2', text: '虚析构为什么必须有' },
      { type: 'code', lang: 'cpp', name: 'virtual_dtor.cpp', code: code`
#include <iostream>

class Base {
public:
    virtual ~Base() { std::cout << "Base 析构\n"; }
};

class Derived : public Base {
public:
    ~Derived() override { std::cout << "Derived 析构\n"; }
};

int main() {
    Base* p = new Derived();
    delete p;      // 有虚析构：两个都会执行；没有：只执行 Base，Derived 的资源泄漏
    return 0;
}
` },
      { type: 'table', head: ['概念', '关键字', '说明'], rows: [
        ['虚函数', '`virtual`', '可被派生类覆写，运行时决定版本'],
        ['纯虚函数', '`= 0`', '派生类必须实现，基类不能实例化'],
        ['抽象类', '含纯虚函数', '只能作为接口使用'],
        ['覆写检查', '`override`', '签名不匹配时报错'],
        ['禁止覆写', '`final`', '类或函数不再允许被继承/覆写']
      ] },

      { type: 'h2', text: '对象切片' },
      { type: 'code', lang: 'cpp', name: 'slice.cpp', code: code`
#include <iostream>

struct Base { virtual void who() const { std::cout << "Base\n"; } };
struct Derived : Base { void who() const override { std::cout << "Derived\n"; } };

void takeByValue(Base b) { b.who(); }        // 按值传：派生部分被切掉
void takeByRef(const Base& b) { b.who(); }   // 按引用传：保持多态

int main() {
    Derived d;
    takeByValue(d);    // Base    ← 切片，多态失效
    takeByRef(d);      // Derived
    return 0;
}
` },
      { type: 'note', kind: 'warn', title: '多态对象一律用指针或引用', text: '把派生类对象按值赋给基类变量，只会保留基类那部分成员，派生类的数据和行为全部丢失。' },

      { type: 'h2', text: '何时用继承' },
      { type: 'list', items: [
        '**是（is-a）关系**：`Circle` 是一种 `Shape`，适合继承。',
        '**有（has-a）关系**：汽车有引擎，用成员变量组合，不要继承。',
        '**只为复用代码而继承**：通常是设计味道，优先考虑组合或模板。',
        '**要运行时替换行为**：接口 + 虚函数是标准做法；编译期就确定的用模板。'
      ] },

      { type: 'quiz', questions: [
        { q: '多态生效的必要条件不包括？', options: ['基类函数是 virtual', '通过基类指针或引用调用', '派生类用 override 覆写', '对象按值传给基类参数'], answer: 3, explain: '按值传参会发生对象切片，多态失效。' },
        { q: '多态基类为什么需要虚析构？', options: ['提高性能', '保证 delete 基类指针时正确调用派生类析构', '语法要求', '防止内存碎片'], answer: 1, explain: '否则只调用基类析构，派生类资源泄漏。' },
        { q: '纯虚函数 `virtual void f() = 0;` 意味着？', options: ['函数体为空', '派生类必须实现，基类不可实例化', '运行时崩溃', '等价于空实现'], answer: 1, explain: '含纯虚函数的类是抽象类，只能作为接口。' }
      ] }
    ]
  },
  {
    id: 'stl-containers',
    part: '面向对象与 STL',
    tag: 'STL',
    title: 'STL 容器与迭代器',
    minutes: 18,
    goal: '按场景选对容器',
    summary: 'vector/list/deque、map/set/unordered_map、迭代器与范围 for，附选型对照表。',
    blocks: [
      { type: 'p', text: 'STL 容器是 C++ 最值得先学的东西：它们把内存管理、扩容、排序都做好了。选容器的唯一标准是**你最常做哪种操作**。' },
      { type: 'h2', text: '序列容器' },
      { type: 'code', lang: 'cpp', name: 'sequence.cpp', code: code`
#include <iostream>
#include <vector>
#include <list>
#include <deque>

int main() {
    std::vector<int> v{1, 2, 3};        // 连续内存，随机访问最快（默认选它）
    v.push_back(4);
    std::cout << v[2] << " " << v.size() << "\n";

    std::list<int> l{1, 2, 3};          // 双向链表，任意位置插入 O(1)
    l.push_front(0);
    l.remove(2);                        // 按值删除所有 2

    std::deque<int> d{1, 2};            // 双端队列，两头插入都快
    d.push_front(0);
    d.push_back(3);

    std::cout << l.size() << " " << d.size() << "\n";
    return 0;
}
` },
      { type: 'h2', text: '关联容器：查找 O(log n)' },
      { type: 'code', lang: 'cpp', name: 'map.cpp', code: code`
#include <iostream>
#include <map>
#include <set>
#include <string>

int main() {
    std::map<std::string, int> scores;      // 按 key 自动排序（红黑树）
    scores["小明"] = 92;
    scores["小红"] = 88;
    scores["小明"] = 95;                    // 覆盖

    for (const auto& [name, score] : scores) {      // C++17 结构化绑定
        std::cout << name << ": " << score << "\n";
    }

    // 查找：不要用 []，它会插入默认值！
    if (auto it = scores.find("小刚"); it != scores.end()) {
        std::cout << it->second << "\n";
    } else {
        std::cout << "没有这个人\n";
    }

    std::set<int> s{3, 1, 2, 3};
    std::cout << "去重后 " << s.size() << "\n";      // 3
    s.insert(5);
    std::cout << (s.count(5) ? "有 5" : "没 5") << "\n";
    return 0;
}
` },
      { type: 'note', kind: 'danger', title: '`m[key]` 会悄悄插入元素', text: '用不存在的 key 访问 `map` 会创建默认值（int 为 0）。只想查的话用 `find` 或 `count`。C++17 起可用 `contains`：`if (m.contains(key))`。' },

      { type: 'h2', text: '哈希容器：查找 O(1)' },
      { type: 'code', lang: 'cpp', name: 'unordered.cpp', code: code`
#include <iostream>
#include <unordered_map>
#include <string>

int main() {
    std::unordered_map<std::string, int> freq;
    for (const std::string w : {"a", "b", "a", "c", "a"}) {
        ++freq[w];                        // 不存在时先默认构造 0 再 +1
    }
    for (const auto& [k, c] : freq) {
        std::cout << k << " 出现 " << c << " 次\n";
    }
    std::cout << freq.at("a") << "\n";    // at 不存在会抛异常
    return 0;
}
` },
      { type: 'table', head: ['容器', '底层', '查找', '插入', '顺序'], rows: [
        ['`vector`', '动态数组', 'O(1) 下标 / O(n) 查找', '末尾均摊 O(1)', '插入顺序'],
        ['`deque`', '分段数组', 'O(1) 下标', '两端 O(1)', '插入顺序'],
        ['`list`', '双向链表', 'O(n)', '已知位置 O(1)', '插入顺序'],
        ['`map` / `set`', '红黑树', 'O(log n)', 'O(log n)', '按 key 有序'],
        ['`unordered_map`', '哈希表', '均摊 O(1)', '均摊 O(1)', '无序']
      ] },

      { type: 'h2', text: '迭代器与遍历' },
      { type: 'code', lang: 'cpp', name: 'iter.cpp', code: code`
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v{1, 2, 3, 4, 5};

    for (auto it = v.begin(); it != v.end(); ++it) {
        std::cout << *it << " ";
    }
    std::cout << "\n";

    // 遍历时删除元素：必须用 erase 的返回值更新迭代器
    for (auto it = v.begin(); it != v.end(); ) {
        if (*it % 2 == 0) it = v.erase(it);     // erase 返回下一个位置
        else ++it;
    }
    for (int x : v) std::cout << x << " ";       // 1 3 5
    std::cout << "\n";

    // C++20 起可用 std::erase_if(v, 谓词)
    return 0;
}
` },
      { type: 'note', kind: 'warn', title: '迭代器失效', text: '`vector` 扩容后所有旧迭代器、指针、引用全部失效；`map` 插入不影响其它元素。遍历中修改容器前，先确认这个容器的失效规则。' },

      { type: 'quiz', questions: [
        { q: '需要在中间频繁插入删除，选哪个容器？', options: ['vector', 'list', 'array', 'unordered_map'], answer: 1, explain: '链表已知位置插入删除是 O(1)，vector 要移动后续元素。' },
        { q: '`map` 用不存在的 key 做 `m[k]` 会怎样？', options: ['抛异常', '返回 nullptr', '插入一个默认值并返回引用', '编译失败'], answer: 2, explain: '这就是要用 find / contains 判断存在性的原因。' },
        { q: '遍历 vector 并删除元素时，正确做法是？', options: ['it++ 后再 erase', '用 erase 的返回值更新迭代器', '先记录再统一删除一定错', '用 for (int x : v) 删除'], answer: 1, explain: 'erase 返回下一个有效迭代器，否则会跳过元素或失效。' }
      ] }
    ]
  },
  {
    id: 'algorithms-lambda',
    part: '面向对象与 STL',
    tag: 'STL',
    title: 'STL 算法与 Lambda',
    minutes: 17,
    goal: '用算法替代手写循环',
    summary: 'sort/find_if/count_if/accumulate/transform、lambda 捕获模式、函数对象与谓词组合。',
    blocks: [
      { type: 'p', text: 'STL 提供了 100 多个算法，配合 lambda 使用几乎能消灭手写 for 循环。它们都通过迭代器区间 `[first, last)` 工作。' },
      { type: 'h2', text: '排序与查找' },
      { type: 'code', lang: 'cpp', name: 'sort.cpp', code: code`
#include <iostream>
#include <vector>
#include <algorithm>
#include <string>

struct Student {
    std::string name;
    int score;
};

int main() {
    std::vector<int> v{5, 2, 8, 1, 9};

    std::sort(v.begin(), v.end());                       // 升序
    std::sort(v.begin(), v.end(), std::greater<int>());  // 降序

    std::vector<Student> st{{"小明", 92}, {"小红", 88}, {"小刚", 95}};
    std::sort(st.begin(), st.end(), [](const Student& a, const Student& b) {
        return a.score > b.score;                        // 按分数降序
    });
    for (const auto& s : st) std::cout << s.name << ":" << s.score << " ";
    std::cout << "\n";

    // 二分查找要求区间已排序
    std::sort(v.begin(), v.end());
    bool found = std::binary_search(v.begin(), v.end(), 8);
    std::cout << (found ? "找到 8" : "没有 8") << "\n";

    auto it = std::find(v.begin(), v.end(), 9);
    if (it != v.end()) std::cout << "下标 " << (it - v.begin()) << "\n";
    return 0;
}
` },
      { type: 'note', kind: 'tip', title: '排序稳定性', text: '`std::sort` 不保证相等元素的相对顺序；需要稳定就用 `std::stable_sort`，代价是额外内存。' },

      { type: 'h2', text: 'Lambda：就地写一个小函数' },
      { type: 'code', lang: 'cpp', name: 'lambda.cpp', code: code`
#include <iostream>
#include <vector>
#include <algorithm>

int main() {
    std::vector<int> v{1, 2, 3, 4, 5, 6};

    // [捕获列表](参数) -> 返回类型 { 函数体 }
    int threshold = 3;
    auto count = std::count_if(v.begin(), v.end(), [threshold](int x) {
        return x > threshold;
    });
    std::cout << "大于 3 的有 " << count << " 个\n";

    int total = 0;
    std::for_each(v.begin(), v.end(), [&total](int x) { total += x; });
    std::cout << "总和 " << total << "\n";

    std::vector<int> doubled(v.size());
    std::transform(v.begin(), v.end(), doubled.begin(), [](int x) { return x * 2; });
    for (int x : doubled) std::cout << x << " ";
    std::cout << "\n";
    return 0;
}
` },
      { type: 'table', head: ['捕获写法', '含义', '风险'], rows: [
        ['`[]`', '不捕获任何外部变量', '安全'],
        ['`[x]`', '按值捕获 x（副本）', '修改副本不影响外部'],
        ['`[&x]`', '按引用捕获 x', '生命周期问题：引用可能悬空'],
        ['`[=]`', '按值捕获所有用到的变量', '大对象会拷贝'],
        ['`[&]`', '按引用捕获所有用到的变量', '异步/延迟执行时高危']
      ] },
      { type: 'note', kind: 'danger', title: '引用捕获的生命周期', text: 'lambda 保存的是引用，如果它比被引用的变量活得更久（比如存进回调、异步任务），调用时就是访问已销毁的内存。' },

      { type: 'h2', text: '数值算法与去重' },
      { type: 'code', lang: 'cpp', name: 'aggregate.cpp', code: code`
#include <iostream>
#include <vector>
#include <numeric>
#include <algorithm>

int main() {
    std::vector<int> v{3, 1, 4, 1, 5, 9, 2, 6};

    int sum = std::accumulate(v.begin(), v.end(), 0);              // 求和
    int product = std::accumulate(v.begin(), v.end(), 1, std::multiplies<int>());
    std::cout << sum << " " << product << "\n";

    std::cout << "最大值 " << *std::max_element(v.begin(), v.end()) << "\n";
    std::cout << "最小值 " << *std::min_element(v.begin(), v.end()) << "\n";

    // 去重三步：排序 + unique + erase
    std::sort(v.begin(), v.end());
    v.erase(std::unique(v.begin(), v.end()), v.end());
    for (int x : v) std::cout << x << " ";
    std::cout << "\n";

    bool allPositive = std::all_of(v.begin(), v.end(), [](int x) { return x > 0; });
    bool hasNine = std::any_of(v.begin(), v.end(), [](int x) { return x == 9; });
    std::cout << allPositive << " " << hasNine << "\n";
    return 0;
}
` },
      { type: 'note', kind: 'warn', title: 'unique 只去掉相邻重复', text: '`std::unique` 不改变容器大小，只把不重复元素挪到前面并返回新结尾。必须先排序，再用 `erase` 配合它才能真正删除。' },

      { type: 'h2', text: '常用算法速查' },
      { type: 'table', head: ['需求', '算法'], rows: [
        ['排序', '`sort` / `stable_sort`'],
        ['查找值', '`find` / `binary_search`'],
        ['条件计数', '`count_if`'],
        ['是否存在满足条件', '`any_of` / `all_of` / `none_of`'],
        ['变换每个元素', '`transform`'],
        ['累加/折叠', '`accumulate`（numeric）'],
        ['最值', '`max_element` / `min_element`'],
        ['删除满足条件的元素', '`remove_if` + `erase`（C++20 `erase_if`）']
      ] },

      { type: 'quiz', questions: [
        { q: '`[&]` 捕获在什么情况下危险？', options: ['总是危险', 'lambda 比被引用变量活得更久时', '只在多线程', '没有危险'], answer: 1, explain: '引用捕获不延长生命周期，异步回调里常见悬空引用。' },
        { q: '`std::unique` 之后还需要做什么？', options: ['什么都不用', '用 erase 删除尾部多余元素', '再排序一次', '调用 clear'], answer: 1, explain: 'unique 只移动元素并返回新逻辑结尾，容器大小不变。' },
        { q: '`binary_search` 的前提是？', options: ['容器是 vector', '区间已按同样规则排序', '元素唯一', '容器非空'], answer: 1, explain: '二分查找依赖有序性，否则结果无意义。' }
      ] }
    ]
  },
  {
    id: 'templates-modern',
    part: '面向对象与 STL',
    tag: '进阶',
    title: '模板、异常与现代 C++',
    minutes: 24,
    goal: '写出泛型且异常安全的代码',
    summary: '函数模板与类模板、try/catch、RAII、移动语义，最后串成一个小项目。',
    blocks: [
      { type: 'p', text: '模板让"同一份代码适配不同类型"在**编译期**完成，没有运行时开销。这是 STL 的基础，也是 C++ 与 Java 泛型最大的差别。' },
      { type: 'h2', text: '函数模板与类模板' },
      { type: 'code', lang: 'cpp', name: 'template.cpp', code: code`
#include <iostream>
#include <vector>
#include <string>

template <typename T>
T maxOf(T a, T b) {                 // 编译器按实参推导 T
    return a > b ? a : b;
}

template <typename T>
class Stack {
public:
    void push(const T& v) { data_.push_back(v); }
    T pop() {
        T v = data_.back();
        data_.pop_back();
        return v;
    }
    bool empty() const { return data_.empty(); }
    size_t size() const { return data_.size(); }
private:
    std::vector<T> data_;
};

int main() {
    std::cout << maxOf(3, 7) << " " << maxOf(2.5, 1.5) << "\n";
    std::cout << maxOf<std::string>("abc", "abd") << "\n";   // 显式指定类型

    Stack<int> s;
    s.push(1); s.push(2);
    std::cout << s.pop() << " " << s.size() << "\n";
    return 0;
}
` },
      { type: 'note', kind: 'warn', title: '模板定义要放在头文件里', text: '模板在实例化时才生成代码，编译器需要看到完整定义。所以模板通常全部写在 `.h` 中，不能像普通函数那样声明和定义分离到 `.cpp`。' },

      { type: 'h2', text: '异常与 RAII' },
      { type: 'code', lang: 'cpp', name: 'raii.cpp', code: code`
#include <iostream>
#include <stdexcept>
#include <string>

class FileGuard {                       // RAII：构造获取资源，析构释放
public:
    explicit FileGuard(const std::string& path) : path_(path) {
        std::cout << "打开 " << path_ << "\n";
    }
    ~FileGuard() { std::cout << "关闭 " << path_ << "\n"; }
private:
    std::string path_;
};

void work(bool fail) {
    FileGuard f("data.txt");            // 无论是否抛异常，析构都会执行
    if (fail) throw std::runtime_error("读取出错");
    std::cout << "正常完成\n";
}

int main() {
    try {
        work(false);
        work(true);
    } catch (const std::exception& e) {
        std::cout << "捕获：" << e.what() << "\n";
    }
    return 0;
}
` },
      { type: 'p', text: '**RAII**（Resource Acquisition Is Initialization）是 C++ 最重要的惯用法：资源绑在对象生命周期上，靠析构函数自动释放，这样即使中途抛异常也不会泄漏。' },
      { type: 'table', head: ['异常类型', '含义'], rows: [
        ['`std::invalid_argument`', '参数不合法'],
        ['`std::out_of_range`', '下标越界（`at` 抛出）'],
        ['`std::runtime_error`', '运行期错误'],
        ['`std::bad_alloc`', '内存分配失败'],
        ['`std::bad_cast`', '`dynamic_cast` 失败（引用版）']
      ] },

      { type: 'h2', text: '移动语义：避免大对象拷贝' },
      { type: 'code', lang: 'cpp', name: 'move.cpp', code: code`
#include <iostream>
#include <vector>
#include <string>
#include <utility>

int main() {
    std::vector<int> a(1000000, 1);

    std::vector<int> b = a;              // 拷贝：100 万个元素全复制
    std::vector<int> c = std::move(a);   // 移动：只接管指针，O(1)

    std::cout << b.size() << " " << c.size() << " " << a.size() << "\n";
    // 1000000 1000000 0  ← a 已被"掏空"

    std::string s = "hello";
    std::string t = std::move(s);        // s 处于有效但未指定状态
    return 0;
}
` },
      { type: 'note', kind: 'tip', title: '何时 std::move', text: '只在"确定这个对象之后不再需要"时用。对有移动构造的容器/字符串有效；对 `int` 之类内置类型毫无作用。过度使用反而妨碍编译器优化。' },

      { type: 'h2', text: '小项目：简易成绩统计' },
      { type: 'code', lang: 'cpp', name: 'main.cpp', code: code`
#include <algorithm>
#include <fstream>
#include <iostream>
#include <numeric>
#include <sstream>
#include <string>
#include <vector>

struct Student {
    std::string name;
    int score{0};
};

std::vector<Student> load(const std::string& path) {
    std::ifstream in(path);
    if (!in) throw std::runtime_error("无法打开 " + path);

    std::vector<Student> out;
    std::string line;
    std::getline(in, line);                 // 跳过表头
    while (std::getline(in, line)) {
        if (line.empty()) continue;
        std::istringstream ss(line);
        Student s;
        std::string scoreStr;
        if (std::getline(ss, s.name, ',') && std::getline(ss, scoreStr, ',')) {
            s.score = std::stoi(scoreStr);
            out.push_back(s);
        }
    }
    return out;
}

int main(int argc, char** argv) {
    try {
        const std::string path = argc > 1 ? argv[1] : "scores.csv";
        auto students = load(path);

        std::sort(students.begin(), students.end(),
                  [](const Student& a, const Student& b) { return a.score > b.score; });

        for (const auto& s : students)
            std::cout << s.name << "\t" << s.score << "\n";

        double avg = std::accumulate(
            students.begin(), students.end(), 0.0,
            [](double acc, const Student& s) { return acc + s.score; }) / students.size();

        std::cout << "平均分 " << avg << "\n";
        std::cout << "最高分 " << students.front().score << "\n";
    } catch (const std::exception& e) {
        std::cerr << "错误：" << e.what() << "\n";
        return 1;
    }
    return 0;
}
` },
      { type: 'code', lang: 'bash', name: '运行', code: code`
g++ -std=c++17 -Wall -Wextra -O2 main.cpp -o scores
./scores scores.csv
` },
      { type: 'note', kind: 'tip', title: '下一步学什么', text: '① CMake 管理多文件项目；② `std::optional` / `std::variant` / `std::format`（C++17/20）；③ 并发（`std::thread`、`std::mutex`）；④ 用 AddressSanitizer（`-fsanitize=address`）抓内存错误。' },

      { type: 'quiz', questions: [
        { q: '为什么模板通常把实现也写在头文件里？', options: ['写起来方便', '实例化时需要看到完整定义', '编译器限制只能读头文件', '减少编译时间'], answer: 1, explain: '模板在实例化时才生成代码，编译器需要完整定义。' },
        { q: 'RAII 的核心思想是？', options: ['手动 new/delete', '资源绑定对象生命周期，靠析构释放', '用 goto 清理', '异常全部捕获'], answer: 1, explain: '构造获取、析构释放，异常路径也能保证清理。' },
        { q: '`std::vector<int> b = std::move(a);` 之后 a 的状态？', options: ['与 b 共享数据', '被清空但有效（未指定状态）', '已销毁不可用', '编译错误'], answer: 1, explain: '移动后 a 处于有效但未指定的状态，通常为空，不应再依赖其内容。' }
      ] }
    ]
  }
];
