const code = String.raw;
export default [
  {
    id: 'hello-cpp',
    part: '入门',
    tag: '起步',
    title: '从源码到程序：编译与第一行代码',
    minutes: 13,
    goal: '会编译并运行一个 C++ 程序',
    summary: '编译器、编译四步、main 函数、include 与命名空间，以及新手最常见的编译错误。',
    blocks: [
      { type: 'p', text: 'C++ 是**编译型语言**：源码先被编译器翻译成机器码，再由链接器拼成可执行文件。不像 Python 那样有解释器边读边跑，所以你必须先"编译"这一步。' },
      { type: 'h2', text: '准备编译器' },
      { type: 'code', lang: 'bash', name: 'terminal', code: code`
# macOS：安装命令行工具（自带 clang++）
xcode-select --install

# Ubuntu / Debian
sudo apt install build-essential

# Windows：装 MinGW-w64 或直接用 Visual Studio 的 Developer PowerShell
g++ --version
` },
      { type: 'p', text: 'C++20 起有模块（module），但主流仍用头文件。标准版本尽量选 **C++17 或 C++20**，新特性会让代码短很多。' },
      { type: 'h2', text: '第一个程序' },
      { type: 'code', lang: 'cpp', name: 'hello.cpp', code: code`
#include <iostream>     // 引入输入输出流，cout 在这里

int main() {            // 程序入口，必须有且只能有一个
    std::cout << "Hello, C++!" << std::endl;
    return 0;           // 返回 0 表示正常结束
}
` },
      { type: 'code', lang: 'bash', name: '编译并运行', code: code`
g++ -std=c++17 -Wall -Wextra hello.cpp -o hello
./hello
# 输出：Hello, C++!
` },
      { type: 'note', kind: 'tip', title: '编译参数建议', text: '学习期固定用 `g++ -std=c++17 -Wall -Wextra -g`。`-Wall -Wextra` 打开警告，能提前发现大部分未初始化变量、隐式类型转换的问题。' },

      { type: 'h2', text: '代码逐个拆开看' },
      { type: 'table', head: ['部分', '含义'], rows: [
        ['`#include <iostream>`', '预处理指令，把标准输入输出库的声明拷进来'],
        ['`int main()`', '入口函数，`int` 是返回给操作系统的状态码'],
        ['`std::cout`', '标准输出流，`<<` 是"塞进去"运算符'],
        ['`std::endl`', '换行并刷新缓冲区'],
        ['`;`', '语句结束符，缺了必然编译失败']
      ] },
      { type: 'h2', text: '命名空间：省掉 std:: 前缀' },
      { type: 'code', lang: 'cpp', name: 'namespace.cpp', code: code`
#include <iostream>
using std::cout;        // 只引入需要的那几个（推荐）
using std::endl;

int main() {
    cout << "只引入特定名字" << endl;
}

// 另一种写法：using namespace std;
// 小作业里方便，大项目里容易和别的库撞名，不建议
` },

      { type: 'h2', text: '编译的四个阶段' },
      { type: 'list', ordered: true, items: [
        '**预处理**：展开 `#include`、替换 `#define` 宏，产出纯 C++ 代码。',
        '**编译**：把每个 `.cpp` 单独翻译成目标文件 `.o`（汇编 → 机器码）。',
        '**链接**：把多个 `.o` 和库合成一个可执行文件，解决函数符号引用。',
        '**装载运行**：操作系统把程序读进内存，从 `main` 开始执行。'
      ] },
      { type: 'note', kind: 'warn', title: '两类错误要分清', text: '**编译错误**（语法错、类型不匹配）在生成可执行文件之前就报；**链接错误**（undefined reference）往往是"函数声明了但没实现"或"忘了把 .cpp 加进编译命令"。' },
      { type: 'code', lang: 'bash', name: '多文件编译', code: code`
g++ -std=c++17 main.cpp math_utils.cpp -o app

# 或者分步，便于只重编改动过的文件
g++ -c -std=c++17 math_utils.cpp -o math_utils.o
g++ -c -std=c++17 main.cpp -o main.o
g++ main.o math_utils.o -o app
` },

      { type: 'h2', text: '新手的 4 个高频报错' },
      { type: 'table', head: ['报错关键字', '原因', '怎么改'], rows: [
        ['`expected ;`', '上一行漏了分号', '看报错行的**上一行末尾**'],
        ['`undefined reference`', '函数没实现 / 没参与编译', '补实现或把源文件加进命令'],
        ['`‘cout’ was not declared`', '忘了 `#include <iostream>`', '补头文件'],
        ['`Permission denied`', '在 Windows 上误运行 `.o`', '运行 `hello.exe`']
      ] },

      { type: 'quiz', questions: [
        { q: 'C++ 程序的入口是？', options: ['start()', 'main()', 'init()', '无需入口'], answer: 1, explain: '标准要求程序从 main 开始执行。' },
        { q: '`#include <iostream>` 的作用是？', options: ['运行程序', '预处理阶段把头文件内容包含进来', '链接库', '定义 main'], answer: 1, explain: '预处理器把它替换成头文件里的声明，让编译器认识 cout。' },
        { q: '出现 `undefined reference to ...` 通常表示？', options: ['语法错误', '链接阶段找不到函数实现', '内存不足', '头文件写错'], answer: 1, explain: '编译器知道声明但找不到实现，属于链接错误。' }
      ] }
    ]
  },
  {
    id: 'types',
    part: '入门',
    tag: '基础',
    title: '基本类型、变量与常量',
    minutes: 15,
    goal: '搞清类型大小与初始化方式',
    summary: 'int/double/char/bool、sizeof、const 与 constexpr、auto、字面量与类型转换陷阱。',
    blocks: [
      { type: 'p', text: 'C++ 是**静态强类型**语言：变量类型在编译期就确定，且默认不做运行时检查。类型选错不会立刻报错，但会算错数。' },
      { type: 'h2', text: '常用类型一览' },
      { type: 'table', head: ['类型', '典型大小', '范围/说明'], rows: [
        ['`int`', '4 字节', '约 ±21 亿'],
        ['`long long`', '8 字节', '约 ±9.2×10¹⁸'],
        ['`float`', '4 字节', '约 7 位有效数字'],
        ['`double`', '8 字节', '约 15 位有效数字'],
        ['`char`', '1 字节', '单个字符 / 小整数'],
        ['`bool`', '1 字节', '`true` / `false`'],
        ['`std::string`', '24~32 字节', '可变长字符串']
      ] },
      { type: 'code', lang: 'cpp', name: 'types.cpp', code: code`
#include <iostream>

int main() {
    int age = 20;
    long long population = 8'000'000'000LL;   // 数字分隔符，C++14 起
    double price = 19.9;
    char grade = 'A';                         // 单引号：字符
    bool ok = true;

    std::cout << age << " " << price << " " << grade << " " << ok << "\n";
    std::cout << "int 占 " << sizeof(int) << " 字节\n";
    std::cout << "double 占 " << sizeof(double) << " 字节\n";
    return 0;
}
` },
      { type: 'note', kind: 'warn', title: 'char 和字符串不是一回事', text: "`'A'` 是字符（1 字节），`\"A\"` 是字符串字面量（带 `\\0` 结尾的数组）。`std::string` 要用双引号，并且记得 `#include <string>`。" },

      { type: 'h2', text: '初始化：三种写法与一个大坑' },
      { type: 'code', lang: 'cpp', name: 'init.cpp', code: code`
int a = 5;          // 拷贝初始化
int b(5);           // 直接初始化
int c{5};           // 列表初始化（C++11，推荐）

int d{};            // 值初始化 → 0
// int e;           // 未初始化！值是不确定的（不是 0）

// 列表初始化禁止"窄化转换"，编译期就能抓错
// int bad{3.9};    // 报错：从 double 到 int 的窄化
int ok = 3.9;       // 合法但会截断成 3，很危险

double price{9.9};
` },
      { type: 'note', kind: 'danger', title: '未初始化变量', text: '局部变量不初始化时其值是不确定的，读它是未定义行为（UB）。养成习惯：**声明时就给初值**，哪怕写 `int x{};`。' },

      { type: 'h2', text: 'const 与 constexpr' },
      { type: 'code', lang: 'cpp', name: 'const.cpp', code: code`
const double PI = 3.14159;          // 运行期常量，不可修改
constexpr int MAX_USERS = 100;      // 编译期常量，可用于数组长度

// PI = 3.0;                        // 编译错误

constexpr int square(int x) { return x * x; }   // 可在编译期求值
int arr[square(3)]{};               // 长度 9

// 传参用 const 引用：不拷贝，也保证函数不改它
#include <string>
void printName(const std::string& name);
` },
      { type: 'h2', text: 'auto 与类型推导' },
      { type: 'code', lang: 'cpp', name: 'auto.cpp', code: code`
#include <vector>
#include <string>

auto n = 42;                 // int
auto d = 3.14;               // double
auto s = std::string("hi");  // std::string
auto flag = true;            // bool

std::vector<int> v{1, 2, 3};
auto it = v.begin();         // 不用写 std::vector<int>::iterator

// 注意：auto 会丢掉引用和 const
const int& r = n;
auto copy = r;               // int（拷贝），不是引用
auto& ref = r;               // 保留引用
` },

      { type: 'h2', text: '隐式转换的坑' },
      { type: 'code', lang: 'cpp', name: 'cast.cpp', code: code`
int a = 7, b = 2;
std::cout << a / b << "\n";                    // 3     整数除法，直接截断

double c = a / b;                              // 3     先算整数再赋值
double d = static_cast<double>(a) / b;         // 3.5   正确做法

unsigned int u = 0;
// u - 1 会回绕成 4294967295
std::cout << (u - 1) << "\n";

// 有符号与无符号混用非常危险，比较时无符号会被转成巨大正数
` },
      { type: 'note', kind: 'tip', title: '整数除法与浮点', text: '只要参与运算的两个数都是整型，结果就是整型。想要小数结果，先把其中一个 `static_cast<double>`。' },

      { type: 'quiz', questions: [
        { q: '`int a = 7, b = 2; double r = a / b;` 里 r 的值是？', options: ['3.5', '3.0', '3', '编译错误'], answer: 1, explain: '先做整数除法得 3，再转成 double，所以是 3.0。' },
        { q: '`int x{};` 的值是？', options: ['不确定', '0', '编译错误', '1'], answer: 1, explain: '花括号空列表表示值初始化，内置类型得到 0。' },
        { q: '`constexpr` 相比 `const` 的特点是？', options: ['运行期才确定', '要求编译期可求值', '只能修饰指针', '不能修饰函数'], answer: 1, explain: 'constexpr 表示编译期常量表达式，可用于数组长度等场景。' }
      ] }
    ]
  },
  {
    id: 'io-operators',
    part: '入门',
    tag: '基础',
    title: '输入输出与运算符',
    minutes: 14,
    goal: '读写数据、做正确的运算',
    summary: 'cin/cout、格式化输出、算术与位运算、自增前缀后缀、短路求值的实战差别。',
    blocks: [
      { type: 'p', text: 'C++ 用流（stream）做输入输出：`<<` 把数据写进流，`>>` 从流里取出数据。类型由编译器自动匹配，不需要像 `printf` 那样写格式符。' },
      { type: 'h2', text: 'cin / cout 基础' },
      { type: 'code', lang: 'cpp', name: 'io.cpp', code: code`
#include <iostream>
#include <string>

int main() {
    int age{};
    std::string name;

    std::cout << "请输入年龄和姓名：";
    std::cin >> age >> name;             // 空格/换行分隔，自动跳过空白

    std::cout << "你好，" << name << "，你 " << age << " 岁\n";

    // 读整行（含空格）要用 getline
    std::cin.ignore();                   // 清掉上一行残留的换行
    std::string line;
    std::getline(std::cin, line);
    std::cout << "你输入的是：" << line << "\n";
    return 0;
}
` },
      { type: 'note', kind: 'warn', title: 'cin 与 getline 混用', text: '`cin >>` 会把换行符留在缓冲区，紧接着 `getline` 会读到空行。中间加一句 `cin.ignore()` 即可，这是最经典的输入 bug。' },

      { type: 'h2', text: '格式化输出' },
      { type: 'code', lang: 'cpp', name: 'format.cpp', code: code`
#include <iostream>
#include <iomanip>      // setw / setprecision / fixed

int main() {
    double pi = 3.14159265;
    std::cout << std::fixed << std::setprecision(2) << pi << "\n";   // 3.14

    std::cout << std::setw(8) << "abc" << "|\n";      // 右对齐宽度 8
    std::cout << std::left << std::setw(8) << "abc" << "|\n";
    std::cout << std::boolalpha << true << "\n";      // true 而不是 1

    // C++20 的 std::format 更接近 Python 的 f-string
    // #include <format>
    // std::cout << std::format("{:.2f}", pi);
    return 0;
}
` },

      { type: 'h2', text: '运算符全家桶' },
      { type: 'table', head: ['类别', '运算符', '易错点'], rows: [
        ['算术', '`+ - * / %`', '整数除法截断；`%` 只用于整数'],
        ['关系', '`== != < > <= >=`', '`==` 误写成 `=` 是经典 bug'],
        ['逻辑', '`&& || !`', '短路求值'],
        ['位运算', '`& | ^ ~ << >>`', '优先级低于比较，务必加括号'],
        ['赋值', '`= += -= *= /=`', '复合赋值隐含类型转换'],
        ['自增', '`++i` / `i++`', '前缀返回引用，后缀返回旧值副本']
      ] },
      { type: 'code', lang: 'cpp', name: 'operators.cpp', code: code`
#include <iostream>

int main() {
    int i = 5;
    std::cout << i++ << " " << i << "\n";    // 5 6   先取值再自增
    i = 5;
    std::cout << ++i << " " << i << "\n";    // 6 6   先自增再取值

    std::cout << (5 & 3) << "\n";            // 1     按位与
    std::cout << (5 | 3) << "\n";            // 7
    std::cout << (1 << 4) << "\n";           // 16    左移 = 乘 2^4

    // 判断奇偶：位运算比 % 快（但对负数要注意）
    int n = 7;
    std::cout << ((n & 1) ? "奇数" : "偶数") << "\n";

    // 短路：左边为假，右边不执行
    int* p = nullptr;
    if (p != nullptr && *p > 0) {            // 顺序不能反，否则解引用空指针
        std::cout << "正数\n";
    }
    return 0;
}
` },
      { type: 'note', kind: 'danger', title: '短路求值的顺序', text: '`if (p && *p > 0)` 之所以安全，是因为 `p` 为假时右边直接被跳过。写成 `*p > 0 && p` 就会解引用空指针，程序可能直接崩溃。' },

      { type: 'h2', text: 'typeid 与常见数值操作' },
      { type: 'code', lang: 'cpp', name: 'math.cpp', code: code`
#include <iostream>
#include <cmath>
#include <algorithm>

int main() {
    std::cout << std::abs(-5) << "\n";              // 5
    std::cout << std::sqrt(16.0) << "\n";           // 4
    std::cout << std::pow(2, 10) << "\n";           // 1024
    std::cout << std::max(3, 7) << "\n";            // 7
    std::cout << std::round(2.6) << "\n";           // 3

    // 浮点比较不要用 ==
    double x = 0.1 + 0.2;
    if (std::abs(x - 0.3) < 1e-9) std::cout << "约等于\n";
    return 0;
}
` },
      { type: 'quiz', questions: [
        { q: '`std::cin >> n; std::getline(std::cin, s);` 后 s 很可能是？', options: ['用户输入的整行', '空字符串', '报错', '数字'], answer: 1, explain: '>> 留下的换行被 getline 立即读走，得到空串，需要 cin.ignore()。' },
        { q: '`int i = 3; cout << i++ + ++i;` 这类写法的问题是？', options: ['语法错误', '同一表达式中多次修改同一变量属未定义行为', '结果一定是 8', '编译很慢'], answer: 1, explain: 'C++ 未规定求值顺序，这种写法是 UB，不同编译器结果可能不同。' },
        { q: '`p != nullptr && *p > 0` 这样写安全的原因是？', options: ['p 一定是有效指针', '&& 短路，p 为空时不解引用', '编译器会检查', '抛出异常'], answer: 1, explain: '逻辑与从左到右短路，左侧为假时右侧不求值。' }
      ] }
    ]
  },
  {
    id: 'control',
    part: '入门',
    tag: '语法',
    title: '流程控制：if / switch / 循环',
    minutes: 16,
    goal: '写出清晰的分支与循环',
    summary: 'if-else、switch 的 fallthrough、三种循环、范围 for 与循环控制语句。',
    blocks: [
      { type: 'p', text: 'C++ 的流程控制和 C 一脉相承：`if`、`switch`、`for`、`while`、`do-while`，加上 `break` / `continue`。C++11 之后多了**范围 for**，遍历容器时非常方便。' },
      { type: 'h2', text: '条件分支' },
      { type: 'code', lang: 'cpp', name: 'if.cpp', code: code`
#include <iostream>

int main() {
    int score = 82;

    if (score >= 90) {
        std::cout << "A\n";
    } else if (score >= 80) {
        std::cout << "B\n";
    } else {
        std::cout << "C\n";
    }

    // C++17 初始化语句，把变量限制在 if 作用域内
    if (int n = score / 10; n >= 9) {
        std::cout << "优秀\n";
    }

    // 三目运算符
    std::string level = (score >= 60) ? "及格" : "不及格";
    std::cout << level << "\n";
    return 0;
}
` },
      { type: 'h2', text: 'switch 与穿透' },
      { type: 'code', lang: 'cpp', name: 'switch.cpp', code: code`
#include <iostream>

void handle(int cmd) {
    switch (cmd) {
        case 1:
        case 2:                       // 两个 case 共用逻辑
            std::cout << "启动\n";
            break;                    // 忘了 break 会继续往下执行
        case 3:
            std::cout << "停止\n";
            break;
        default:
            std::cout << "未知命令\n";
            break;
    }
}

int main() {
    handle(1);
    handle(3);
    handle(9);
    return 0;
}
` },
      { type: 'note', kind: 'warn', title: 'switch 只能比较整型', text: '`switch` 的表达式必须是整型或枚举，不能是 `std::string`。字符串分支用 `if / else if` 或者 `std::map<std::string, std::function<...>>`。' },
      { type: 'p', text: '如果确实需要穿透（比如多个 case 走同一段），加 `[[fallthrough]];` 明确告诉编译器"这是故意的"，避免被警告。' },

      { type: 'h2', text: '三种循环' },
      { type: 'code', lang: 'cpp', name: 'loops.cpp', code: code`
#include <iostream>
#include <vector>

int main() {
    for (int i = 0; i < 3; ++i) std::cout << i << " ";     // 0 1 2
    std::cout << "\n";

    int n = 3;
    while (n > 0) { std::cout << n-- << " "; }             // 3 2 1
    std::cout << "\n";

    int k = 0;
    do {
        std::cout << "至少执行一次 " << k << "\n";
        ++k;
    } while (k < 0);

    // 范围 for：遍历容器最简洁
    std::vector<int> v{10, 20, 30};
    for (int x : v) std::cout << x << " ";
    std::cout << "\n";

    // 想修改元素必须用引用
    for (int& x : v) x *= 2;
    for (const auto& x : v) std::cout << x << " ";          // 20 40 60
    std::cout << "\n";
    return 0;
}
` },
      { type: 'note', kind: 'danger', title: '范围 for 里改不到原数据', text: '`for (int x : v)` 是拷贝，`x *= 2` 不会影响容器。要修改用 `for (int& x : v)`。另外遍历时**不要**对容器增删元素，迭代器会失效。' },

      { type: 'h2', text: 'break / continue 与嵌套' },
      { type: 'code', lang: 'cpp', name: 'break.cpp', code: code`
#include <iostream>

int main() {
    for (int i = 1; i <= 20; ++i) {
        if (i % 2 == 0) continue;        // 跳过偶数
        if (i > 9) break;                // 超过 9 就退出循环
        std::cout << i << " ";           // 1 3 5 7 9
    }
    std::cout << "\n";

    // 找质数：两层循环 + 布尔标记
    for (int n = 2; n <= 20; ++n) {
        bool isPrime = true;
        for (int d = 2; d * d <= n; ++d) {
            if (n % d == 0) { isPrime = false; break; }
        }
        if (isPrime) std::cout << n << " ";
    }
    std::cout << "\n";
    return 0;
}
` },
      { type: 'note', kind: 'tip', title: '避免死循环', text: '`while` 里忘记改变条件变量是最常见的死循环来源。写 `while (true)` 时，循环体内必须有明确的 `break` 出口或 `return`。' },

      { type: 'quiz', questions: [
        { q: '`switch` 里忘记写 `break` 会怎样？', options: ['编译错误', '继续执行下一个 case（穿透）', '自动退出', '跳过 default'], answer: 1, explain: '这就是 fallthrough，通常表现为意外的行为，除非你有意为之。' },
        { q: '`for (int x : v) x *= 2;` 的结果是？', options: ['v 中元素翻倍', 'v 不变', '编译错误', 'v 被清空'], answer: 1, explain: 'x 是元素副本，修改副本不影响容器，需要用 `int& x`。' },
        { q: 'do-while 与 while 的关键区别？', options: ['语法不同而已', 'do-while 至少执行一次循环体', 'do-while 更快', 'while 不能用 break'], answer: 1, explain: 'do-while 先执行后判断，因此循环体至少跑一次。' }
      ] }
    ]
  }
];
