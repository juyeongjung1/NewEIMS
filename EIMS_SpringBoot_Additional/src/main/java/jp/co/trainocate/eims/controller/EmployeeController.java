package jp.co.trainocate.eims.controller;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

import org.springframework.beans.BeanUtils;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;

import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import jp.co.trainocate.eims.entity.Employee;
import jp.co.trainocate.eims.form.EmployeeForm;
import jp.co.trainocate.eims.service.DepartmentService;
import jp.co.trainocate.eims.service.EmployeeService;

@Controller
@RequiredArgsConstructor
public class EmployeeController {

    private final EmployeeService employeeService;
    private final DepartmentService departmentService;
    private final HttpSession session;

    /** トップページを表示する */
    @GetMapping({"/", "/index"})
    public String index() {
        return "index";
    }

    /** 社員一覧を表示する */
    @GetMapping("/employeeList")
    public String showEmployeeList(Model model) {
        model.addAttribute("employees", employeeService.findAll());
        return "employee_list";
    }

    /** 社員詳細を表示する */
    @GetMapping("/detail/{empNo}")
    public String showDetail(@PathVariable Integer empNo, Model model) {
        Employee employee = employeeService.findById(empNo);
        if (employee == null) {
            // 対象が存在しない場合は検索画面へ戻す
            return "redirect:/search";
        }
        model.addAttribute("employee", employee);
        return "employee_detail";
    }

    /** 退職者一覧を表示する */
    @GetMapping("/retireeList")
    public String showRetireeList(Model model) {
        model.addAttribute("retirees", employeeService.findRetirees());
        return "retiree_list";
    }

    /** 復元処理を行う */
    @PostMapping("/restore/{empNo}")
    public String restore(@PathVariable Integer empNo) {
        employeeService.restoreById(empNo);
        return "redirect:/retireeList";
    }

    /** 物理削除処理を行う */
    @PostMapping("/physicalDelete/{empNo}")
    public String physicalDelete(@PathVariable Integer empNo) {
        employeeService.physicalDeleteById(empNo);
        return "redirect:/retireeList";
    }

    /** 検索画面を表示する */
    @GetMapping("/search")
    public String showSearch(Model model) {
        model.addAttribute("departments", departmentService.findAll());
        return "search";
    }

    /** 社員番号で検索 */
    @GetMapping("/selectByEmpNo")
    public String searchByEmpNo(Integer empNo, Model model) {
        if (empNo == null) {
            model.addAttribute("message", "社員番号を入力してください。");
            model.addAttribute("departments", departmentService.findAll());
            return "search";
        }

        Employee employee = employeeService.findById(empNo);
        if (employee != null && employee.getDeleteFlg() == 0) {
            // ヒットした場合は詳細画面を直接表示
            model.addAttribute("employee", employee);
            return "employee_detail";
        }
        // ヒットしない場合は結果画面へ（0件表示用）
        model.addAttribute("employees", new ArrayList<Employee>());
        return "search_result";
    }

    /** 氏名で検索 */
    @GetMapping("/selectByEmpName")
    public String searchByEmpName(String keyword, Model model) {
        // isBlank() は、空文字または空白（半角・全角など）だけの場合に true を返す
        if (keyword == null || keyword.isBlank()) {
            model.addAttribute("message", "社員名を入力してください。");
            model.addAttribute("departments", departmentService.findAll());
            return "search";
        }

        List<Employee> employees = employeeService.findByEmpName(keyword);
        model.addAttribute("employees", employees);
        return "search_result";
    }

    /** 部署番号で検索 */
    @GetMapping("/selectByDeptNo")
    public String searchByDeptNo(Integer deptNo, Model model) {
        if (deptNo == null) {
            model.addAttribute("message", "部署を選択してください。");
            model.addAttribute("departments", departmentService.findAll());
            return "search";
        }

        List<Employee> employees = employeeService.findByDeptNo(deptNo);
        model.addAttribute("employees", employees);
        return "search_result";
    }

    /** 確認画面ごとに、パスワードを除いた修正用の入力値を保持する。 */
    private void prepareDraft(EmployeeForm form, Model model) {
        EmployeeForm draft = new EmployeeForm();
        BeanUtils.copyProperties(form, draft, "password");
        String draftId = UUID.randomUUID().toString();
        session.setAttribute("employeeDraft:" + draftId, draft);
        model.addAttribute("draftId", draftId);
    }

    /** 別のタブや別の社員の入力値を使わないよう、修正用IDと社員番号を照合する。 */
    private EmployeeForm findDraft(String draftId, Integer empNo, Model model) {
        if (draftId != null && session.getAttribute("employeeDraft:" + draftId) instanceof EmployeeForm draft
                && Objects.equals(draft.getEmpNo(), empNo)) {
            model.addAttribute("draftId", draftId);
            return draft;
        }
        return null;
    }

    /** 再確認または確定のPOSTで、前の確認画面の控えを破棄する。 */
    private void discardDraft(String draftId) {
        if (draftId != null) {
            session.removeAttribute("employeeDraft:" + draftId);
        }
    }

    /** 登録画面を表示する（初回は空欄、修正時は入力値を復元） */
    @GetMapping("/input")
    public String showInputPage(@RequestParam(required = false) String draftId, Model model) {
        EmployeeForm draft = findDraft(draftId, null, model);
        model.addAttribute("employeeForm", draft != null ? draft : new EmployeeForm());
        model.addAttribute("departments", departmentService.findAll());
        return "input";
    }

    /** 登録内容を確認する */
    @PostMapping("/inputConfirm")
    public String confirmRegistration(@Valid EmployeeForm employeeForm, BindingResult bindingResult,
            @RequestParam(required = false) String draftId, Model model) {
        discardDraft(draftId);
        if (bindingResult.hasErrors()) {
            String password = employeeForm.getPassword();
            if (password == null || password.isBlank()) {
                model.addAttribute("passwordBlank", true);
            }
            model.addAttribute("departments", departmentService.findAll());
            return "input";
        }
        // 部署名を表示するために部署情報を取得
        model.addAttribute("department", departmentService.findById(employeeForm.getDeptNo()));
        prepareDraft(employeeForm, model);
        return "input_confirm";
    }

    /** 新規社員を保存する */
    @PostMapping("/saveEmployee")
    public String saveEmployee(EmployeeForm employeeForm,
            @RequestParam(required = false) String draftId, Model model) {
        Employee employee = employeeService.save(employeeForm);
        discardDraft(draftId);
        model.addAttribute("employee", employee);
        return "input_complete";
    }

    /** 削除確認画面を表示する */
    @GetMapping("/deleteConfirm/{empNo}")
    public String deleteConfirm(@PathVariable Integer empNo, Model model) {
        Employee employee = employeeService.findById(empNo);
        if (employee == null) {
            model.addAttribute("employees", new ArrayList<Employee>());
            model.addAttribute("message", "指定された社員情報は存在しないため、削除できません。");
            return "search_result";
        }
        model.addAttribute("employee", employee);
        return "delete_confirm";
    }

    /** 社員を削除する */
    @PostMapping("/deleteEmployee")
    public String deleteEmployee(Integer empNo, Model model) {
        if (empNo == null || employeeService.findById(empNo) == null) {
            model.addAttribute("employees", new ArrayList<Employee>());
            model.addAttribute("message", "指定された社員情報は存在しないため、削除できません。");
            return "search_result";
        }
        employeeService.deleteById(empNo);
        return "delete_complete";
    }

    /** 変更画面を表示する（初回は登録内容、修正時は入力値を復元） */
    @GetMapping("/changeInput/{empNo}")
    public String changeInput(@PathVariable Integer empNo,
            @RequestParam(required = false) String draftId, Model model) {
        EmployeeForm employeeForm = findDraft(draftId, empNo, model);
        if (employeeForm == null) {
            employeeForm = new EmployeeForm();
            Employee employee = employeeService.findById(empNo);
            if (employee == null) {
                // 対象が存在しない場合は検索画面へ戻す
                return "redirect:/search";
            }
            employeeForm.setEmpNo(employee.getEmpNo());
            employeeForm.setLastName(employee.getLastName());
            employeeForm.setFirstName(employee.getFirstName());
            employeeForm.setLastKana(employee.getLastKana());
            employeeForm.setFirstKana(employee.getFirstKana());
            employeeForm.setGender(employee.getGender());
            employeeForm.setDeptNo(employee.getDeptNo());
        }
        model.addAttribute("employeeForm", employeeForm);
        model.addAttribute("departments", departmentService.findAll());
        return "change";
    }

    /** 変更内容を確認する */
    @PostMapping("/changeConfirm")
    public String changeConfirm(@Valid EmployeeForm employeeForm, BindingResult bindingResult,
            @RequestParam(required = false) String draftId, Model model) {
        discardDraft(draftId);
        if (bindingResult.hasErrors()) {
            String password = employeeForm.getPassword();
            if (password == null || password.isBlank()) {
                model.addAttribute("passwordBlank", true);
            }
            model.addAttribute("departments", departmentService.findAll());
            return "change";
        }
        model.addAttribute("department", departmentService.findById(employeeForm.getDeptNo()));
        prepareDraft(employeeForm, model);
        return "change_confirm";
    }

    /** 社員情報を更新する */
    @PostMapping("/changeEmployee")
    public String changeEmployee(EmployeeForm employeeForm,
            @RequestParam(required = false) String draftId, Model model) {
        Employee employee = employeeService.update(employeeForm);
        discardDraft(draftId);
        model.addAttribute("employee", employee);
        return "change_complete";
    }

}
