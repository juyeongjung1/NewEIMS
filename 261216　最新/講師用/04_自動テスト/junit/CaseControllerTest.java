package jp.co.trainocate.eims;

import static org.hamcrest.Matchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import jp.co.trainocate.eims.controller.EmployeeController;
import jp.co.trainocate.eims.entity.Department;
import jp.co.trainocate.eims.entity.Employee;
import jp.co.trainocate.eims.service.DepartmentService;
import jp.co.trainocate.eims.service.EmployeeService;

// T0006 のうち Controller の41件。メソッド名がExcelのIDに対応する。
@WebMvcTest(EmployeeController.class)
@ActiveProfiles("test")
class CaseControllerTest {
    @Autowired MockMvc mvc;
    @MockitoBean EmployeeService employees;
    @MockitoBean DepartmentService departments;

    final Department hr = new Department(100, "人事部");
    final List<Department> depts = List.of(hr, new Department(200, "経理部"), new Department(300, "営業部"));
    final Employee yamada = new Employee(10001, "山田", "陽翔", "ヤマダ", "ヒナタ", "password", 1, hr);
    final Employee nakata = new Employee(10002, "中田", "結衣", "ナカタ", "ユイ", "password", 2, hr);
    final List<Employee> pair = List.of(yamada, nakata);
    final String noResult = "検索条件に一致する社員は見つかりませんでした。";
    final String noTarget = "指定された社員情報は存在しないため、削除できません。";

    ResultActions page(MockHttpServletRequestBuilder request, String name) throws Exception {
        return mvc.perform(request).andExpect(status().isOk()).andExpect(view().name(name));
    }

    @Test void tc004() throws Exception {
        page(get("/index"), "index");
        page(get("/"), "index");
    }

    @Test void tc025() throws Exception {
        when(employees.findAll()).thenReturn(pair);
        page(get("/employeeList"), "employee_list").andExpect(model().attribute("employees", pair));
    }

    @Test void tc026() throws Exception {
        when(employees.findById(10001)).thenReturn(yamada);
        page(get("/detail/10001"), "employee_detail").andExpect(model().attribute("employee", yamada));
    }

    @Test void tc005() throws Exception {
        when(departments.findAll()).thenReturn(depts);
        page(get("/search"), "search").andExpect(model().attribute("departments", depts));
    }

    // 他欄に有効な条件があっても、指定した検索のエラーだけを返す。
    void missing(String uri, String key, String value, String warning) throws Exception {
        when(departments.findAll()).thenReturn(List.of(hr));
        var req = get(uri);
        if (value != null) req.param(key, value);
        if (!key.equals("empNo")) req.param("empNo","10001");
        if (!key.equals("keyword")) req.param("keyword","山");
        if (!key.equals("deptNo")) req.param("deptNo","100");
        page(req,"search").andExpect(model().attribute("departments", List.of(hr)))
            .andExpect(model().attribute("message", warning))
            .andExpect(content().string(containsString(warning)));
        verifyNoInteractions(employees);
    }
    void missingNumber(String n) throws Exception {
        missing("/selectByEmpNo","empNo",n,"社員番号を入力してください。");
    }
    void missingName(String text) throws Exception {
        missing("/selectByEmpName","keyword",text,"社員名を入力してください。");
    }
    void missingDept(String dept) throws Exception {
        missing("/selectByDeptNo","deptNo",dept,"部署を選択してください。");
    }
    @Test void tc008() throws Exception {
        when(employees.findById(10001)).thenReturn(yamada);
        page(get("/selectByEmpNo").param("empNo","10001"), "employee_detail")
            .andExpect(model().attribute("employee", yamada));
    }

    @Test void tc009() throws Exception {
        when(employees.findById(99999)).thenReturn(null);
        page(get("/selectByEmpNo").param("empNo","99999"), "search_result")
            .andExpect(model().attribute("employees", hasSize(0)))
            .andExpect(content().string(containsString(noResult)))
            .andExpect(content().string(not(containsString("社員番号を入力してください。"))));
    }

    @Test void tc010() throws Exception { missingNumber(null); }
    @Test void tc028() throws Exception { missingNumber(""); }
    @Test void tc029() throws Exception { missingNumber(" "); }
    @Test void tc030() throws Exception { missingNumber("　"); }
    @Test void tc042() throws Exception {
        when(employees.findById(10001)).thenReturn(yamada);
        page(get("/selectByEmpNo").param("empNo","10001").param("keyword","山").param("deptNo","100"),
            "employee_detail").andExpect(model().attribute("employee", yamada));
        verify(employees).findById(10001);
        verifyNoMoreInteractions(employees);
    }

    @Test void tc006() throws Exception {
        when(employees.findByEmpName("田")).thenReturn(pair);
        page(get("/selectByEmpName").param("keyword","田"), "search_result")
            .andExpect(model().attribute("employees", pair));
    }

    @Test void tc007() throws Exception {
        when(employees.findByEmpName("該当なし")).thenReturn(List.of());
        page(get("/selectByEmpName").param("keyword","該当なし"), "search_result")
            .andExpect(model().attribute("employees", hasSize(0)))
            .andExpect(content().string(containsString(noResult)));
        verify(employees).findByEmpName("該当なし");
    }

    @Test void tc031() throws Exception { missingName(null); }
    @Test void tc032() throws Exception { missingName(""); }
    @Test void tc033() throws Exception { missingName(" "); }
    @Test void tc034() throws Exception { missingName("　"); }
    void longName(int length) throws Exception {
        String value = " " + "あ".repeat(length - 2) + " ";
        when(employees.findByEmpName(value)).thenReturn(List.of());
        page(get("/selectByEmpName").param("keyword",value).param("empNo","10001"),"search_result")
            .andExpect(model().attribute("employees", hasSize(0)));
        verify(employees).findByEmpName(value);
        verifyNoMoreInteractions(employees);
    }
    @Test void tc039() throws Exception { longName(11); }
    @Test void tc040() throws Exception { longName(256); }

    @Test void tc023() throws Exception {
        when(employees.findByDeptNo(100)).thenReturn(pair);
        page(get("/selectByDeptNo").param("deptNo","100"), "search_result")
            .andExpect(model().attribute("employees", pair));
    }

    @Test void tc035() throws Exception { missingDept(null); }
    @Test void tc036() throws Exception { missingDept(""); }
    @Test void tc037() throws Exception { missingDept(" "); }
    @Test void tc038() throws Exception { missingDept("　"); }

    @Test void tc041() throws Exception {
        when(employees.findByDeptNo(100)).thenReturn(List.of());
        page(get("/selectByDeptNo").param("deptNo","100").param("empNo","10001").param("keyword","山"),
            "search_result").andExpect(model().attribute("employees", hasSize(0)));
        verify(employees).findByDeptNo(100);
        verifyNoMoreInteractions(employees);
    }

    MockHttpServletRequestBuilder form(String url, boolean edit) {
        var req = post(url).param("lastName","山田").param("lastKana","ヤマダ")
            .param("firstName","太郎").param("firstKana","タロウ").param("password","passwords")
            .param("gender","1").param("deptNo","100");
        if (edit) req.param("empNo","10001");
        return req;
    }

    MockHttpServletRequestBuilder current(String url) {
        return post(url).param("empNo","10001").param("lastName","山田").param("lastKana","ヤマダ")
            .param("firstName","陽翔").param("firstKana","ヒナタ").param("password","password")
            .param("gender","1").param("deptNo","100");
    }

    @Test void tc011() throws Exception {
        when(departments.findAll()).thenReturn(depts);
        page(get("/input"),"input").andExpect(model().attributeExists("employeeForm"))
            .andExpect(model().attribute("departments",depts));
    }

    ResultActions confirm(boolean edit) throws Exception {
        when(departments.findById(100)).thenReturn(hr);
        return page(form(edit ? "/changeConfirm" : "/inputConfirm",edit),edit ? "change_confirm" : "input_confirm")
            .andExpect(model().attribute("department",hr))
            .andExpect(model().attribute("employeeForm", allOf(hasProperty("lastName",is("山田")),
                hasProperty("firstName",is("太郎")), hasProperty("lastKana",is("ヤマダ")),
                hasProperty("firstKana",is("タロウ")), hasProperty("gender",is(1)),
                hasProperty("deptNo",is(100)), hasProperty("password",is("passwords")))));
    }
    @Test void tc012() throws Exception { confirm(false); }
    @Test void tc020() throws Exception {
        confirm(true).andExpect(model().attribute("employeeForm",hasProperty("empNo",is(10001))));
    }

    void invalid(boolean edit, boolean tooLong) throws Exception {
        when(departments.findAll()).thenReturn(depts);
        var req = post(edit ? "/changeConfirm" : "/inputConfirm");
        String[] fields = {"lastName","firstName","lastKana","firstKana","password","gender","deptNo"};
        String[] values = {"氏".repeat(11),"名".repeat(11),"し".repeat(21),"め".repeat(21),"p".repeat(17),"1","100"};
        for (int i=0; i<fields.length; i++) req.param(fields[i], tooLong ? values[i] : "");
        var result = page(req,edit ? "change" : "input").andExpect(model().attributeExists("departments"));
        for (int i=0; i<(tooLong ? 5 : 7); i++) {
            result.andExpect(model().attributeHasFieldErrors("employeeForm",fields[i]));
            if (tooLong) result.andExpect(model().attributeHasFieldErrorCode("employeeForm",fields[i],"Size"));
        }
        String required = "パスワードは必須項目です";
        String length = "パスワードは4文字以上16文字以内で入力してください";
        result.andExpect(content().string(containsString(tooLong ? length : required)))
            .andExpect(content().string(not(containsString(tooLong ? required : length))));
        verifyNoInteractions(employees);
    }
    @Test void tc013() throws Exception { invalid(false,false); }
    @Test void tc014() throws Exception { invalid(false,true); }
    @Test void tc021() throws Exception { invalid(true,false); }
    @Test void tc027() throws Exception { invalid(true,true); }

    String confirmDraft(MockHttpSession session, boolean edit) throws Exception {
        when(departments.findById(100)).thenReturn(hr);
        var request = edit ? current("/changeConfirm") : form("/inputConfirm",false);
        var result = page(request.session(session),edit ? "change_confirm" : "input_confirm")
            .andExpect(model().attributeExists("draftId")).andReturn();
        return (String) result.getModelAndView().getModel().get("draftId");
    }

    @Test void tc015() throws Exception {
        var saved = new Employee(20001,"山田","太郎","ヤマダ","タロウ","passwords",1,hr);
        when(employees.save(any())).thenReturn(saved);
        var session = new MockHttpSession();
        var draftId = confirmDraft(session,false);
        page(form("/saveEmployee",false).session(session).param("draftId",draftId),"input_complete")
            .andExpect(model().attribute("employee",saved));
        page(get("/input").session(session).param("draftId",draftId),"input")
            .andExpect(model().attribute("employeeForm",hasProperty("lastName",nullValue())));
        verify(employees).save(any());
    }

    @Test void tc019() throws Exception {
        when(employees.findById(10001)).thenReturn(yamada);
        when(departments.findAll()).thenReturn(depts);
        page(get("/changeInput/10001"),"change").andExpect(model().attribute("departments",depts))
            .andExpect(model().attribute("employeeForm",hasProperty("empNo",is(10001))))
            .andExpect(model().attribute("employeeForm",hasProperty("password",nullValue())));
    }

    @Test void tc022() throws Exception {
        when(employees.update(any())).thenReturn(yamada);
        var session = new MockHttpSession();
        var draftId = confirmDraft(session,true);
        page(current("/changeEmployee").session(session).param("draftId",draftId),"change_complete")
            .andExpect(model().attribute("employee",yamada));
        when(employees.findById(10001)).thenReturn(yamada);
        page(get("/changeInput/10001").session(session).param("draftId",draftId),"change")
            .andExpect(model().attributeDoesNotExist("draftId"));
        verify(employees).findById(10001);
        verify(employees).update(any());
    }

    @Test void tc043() throws Exception {
        when(departments.findAll()).thenReturn(depts);
        var session = new MockHttpSession();
        var draftId = confirmDraft(session,false);
        var otherTab = confirmDraft(session,false);
        page(get("/input").param("draftId",draftId),"input")
            .andExpect(model().attribute("employeeForm",hasProperty("lastName",nullValue())));
        page(get("/input").session(session).param("draftId",draftId),"input").andExpect(model().attribute("departments",depts))
            .andExpect(model().attribute("employeeForm",hasProperty("lastName",is("山田"))))
            .andExpect(model().attribute("employeeForm",hasProperty("password",nullValue())))
            .andExpect(content().string(containsString("type=\"password\"")))
            .andExpect(content().string(not(containsString("value=\"passwords\""))));
        // 再確認でエラーになっても、使った控えだけを破棄する。
        page(post("/inputConfirm").session(session).param("draftId",draftId),"input");
        page(get("/input").session(session).param("draftId",draftId),"input")
            .andExpect(model().attribute("employeeForm",hasProperty("lastName",nullValue())));
        page(get("/input").session(session).param("draftId",otherTab),"input")
            .andExpect(model().attribute("employeeForm",hasProperty("lastName",is("山田"))));
    }

    @Test void tc044() throws Exception {
        when(departments.findAll()).thenReturn(depts);
        var session = new MockHttpSession();
        var draftId = confirmDraft(session,true);
        when(employees.findById(10002)).thenReturn(nakata);
        page(get("/changeInput/10002").session(session).param("draftId",draftId),"change")
            .andExpect(model().attribute("employeeForm",hasProperty("lastName",is("中田"))))
            .andExpect(model().attributeDoesNotExist("draftId"));
        page(get("/changeInput/10001").session(session).param("draftId",draftId),"change").andExpect(model().attribute("departments",depts))
            .andExpect(model().attribute("employeeForm",hasProperty("empNo",is(10001))))
            .andExpect(content().string(containsString("type=\"password\"")))
            .andExpect(model().attribute("employeeForm",hasProperty("firstName",is("陽翔"))))
            .andExpect(model().attribute("employeeForm",hasProperty("password",nullValue())))
            .andExpect(content().string(not(containsString("value=\"password\""))));
        verify(employees,never()).findById(10001);
    }

    @Test void tc016() throws Exception {
        when(employees.findById(10001)).thenReturn(yamada);
        page(get("/deleteConfirm/10001"),"delete_confirm").andExpect(model().attribute("employee",yamada));
    }
    @Test void tc018() throws Exception {
        when(employees.findById(10001)).thenReturn(yamada);
        page(post("/deleteEmployee").param("empNo","10001"),"delete_complete");
        verify(employees).deleteById(10001);
    }
    void absent(MockHttpServletRequestBuilder request) throws Exception {
        when(employees.findById(99999)).thenReturn(null);
        page(request,"search_result").andExpect(model().attribute("employees", hasSize(0)))
            .andExpect(model().attribute("message",noTarget))
            .andExpect(content().string(containsString(noTarget)));
        verify(employees,never()).deleteById(any());
    }
    @Test void tc017() throws Exception { absent(get("/deleteConfirm/99999")); }
    @Test void tc045() throws Exception { absent(post("/deleteEmployee").param("empNo","99999")); }
}
